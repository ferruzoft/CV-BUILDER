import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { net, protocol } from 'electron';
import { PRODUCTION_CSP } from '@shared/csp';
import { APP_HOST, APP_SCHEME } from '@shared/url-policy';
import { resolveInside } from './path-guard';

/** CSP of CV documents printed to PDF: no scripts at all, only inline styles and bundled fonts. */
export const RENDER_CSP =
  "default-src 'none'; style-src 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:; " +
  "script-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

/** In-memory HTML documents served once at app://cv-builder/__render/<token>.html. */
const renderDocuments = new Map<string, string>();

export function putRenderDocument(html: string): { url: string; release(): void } {
  const token = randomBytes(16).toString('hex');
  renderDocuments.set(token, html);
  return {
    url: `${APP_SCHEME}://${APP_HOST}/__render/${token}.html`,
    release: () => {
      renderDocuments.delete(token);
    },
  };
}

/** Must run before `app.whenReady()`. */
export function registerAppSchemeAsPrivileged(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: APP_SCHEME,
      privileges: { standard: true, secure: true, supportFetchAPI: true, codeCache: true },
    },
  ]);
}

async function serveFile(root: string, path: string, csp: string | null): Promise<Response> {
  const filePath = resolveInside(root, path);
  if (filePath === null) return new Response('Forbidden', { status: 403 });
  try {
    const fileResponse = await net.fetch(pathToFileURL(filePath).toString());
    const headers = new Headers(fileResponse.headers);
    if (csp !== null) headers.set('Content-Security-Policy', csp);
    headers.set('X-Content-Type-Options', 'nosniff');
    return new Response(fileResponse.body, { status: fileResponse.status, headers });
  } catch {
    return new Response('Not found', { status: 404 });
  }
}

/**
 * app://cv-builder/…
 *   /fonts/<file>              bundled fonts (resources/fonts)
 *   /__render/<token>.html     CV documents for the hidden print window
 *   anything else              the built renderer, with the strict app CSP
 */
export function handleAppScheme(rendererRoot: string, fontsRoot: string, userFontsRoot: string): void {
  protocol.handle(APP_SCHEME, async (request) => {
    const url = new URL(request.url);
    if (url.host !== APP_HOST) return new Response('Not found', { status: 404 });

    const render = /^\/__render\/([a-f0-9]{32})\.html$/.exec(url.pathname);
    if (render) {
      const html = renderDocuments.get(render[1] ?? '');
      if (html === undefined) return new Response('Not found', { status: 404 });
      return new Response(html, {
        headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': RENDER_CSP },
      });
    }
    if (url.pathname.startsWith('/fonts/')) {
      return serveFile(fontsRoot, url.pathname.slice('/fonts'.length), null);
    }
    // The user's fonts, for printing CVs that use them (only files inside that folder).
    if (url.pathname.startsWith('/user-fonts/')) {
      return serveFile(userFontsRoot, url.pathname.slice('/user-fonts'.length), null);
    }
    return serveFile(rendererRoot, url.pathname, PRODUCTION_CSP);
  });
}
