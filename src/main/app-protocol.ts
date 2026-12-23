import { randomBytes } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pathToFileURL } from 'node:url';
import { net, protocol } from 'electron';
import { PRODUCTION_CSP } from '@shared/csp';
import { APP_HOST, APP_SCHEME } from '@shared/url-policy';
import { parseByteRange } from './byte-range';
import { isFontFile, resolveInsideReal } from './path-guard';

/** CSP of a font file: it is data, nothing in it may run or load (SA-20261223-14). */
const FONT_CSP = "default-src 'none'";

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
      // `stream`: the manual's videos (ADR 0030) play from app://; without it Chromium rejects them.
      privileges: { standard: true, secure: true, supportFetchAPI: true, codeCache: true, stream: true },
    },
  ]);
}

/**
 * A video (the manual's MP4 files, ADR 0030), with byte ranges: Chromium asks for parts of the file to start and
 * to jump, and seeking only works when it gets them (206). `net.fetch` on a file ignores the Range header, so the
 * part is read here (Electron's fs reads inside the app's asar archive too).
 */
async function serveVideo(filePath: string, range: string | null, csp: string): Promise<Response> {
  try {
    const { size } = await stat(filePath);
    const part = parseByteRange(range, size);
    const base = {
      'Content-Type': 'video/mp4',
      'Accept-Ranges': 'bytes',
      'Content-Security-Policy': csp,
      'X-Content-Type-Options': 'nosniff',
    };
    if (part.kind === 'unsatisfiable') {
      return new Response(null, {
        status: 416,
        headers: { ...base, 'Content-Range': `bytes */${String(size)}` },
      });
    }
    if (size === 0) return new Response(null, { status: 200, headers: { ...base, 'Content-Length': '0' } });
    const [start, end] = part.kind === 'part' ? [part.start, part.end] : [0, size - 1];
    const body = Readable.toWeb(createReadStream(filePath, { start, end })) as ReadableStream<Uint8Array>;
    return new Response(body, {
      status: part.kind === 'part' ? 206 : 200,
      headers: {
        ...base,
        'Content-Length': String(end - start + 1),
        ...(part.kind === 'part'
          ? { 'Content-Range': `bytes ${String(start)}-${String(end)}/${String(size)}` }
          : {}),
      },
    });
  } catch {
    return new Response('Not found', { status: 404 });
  }
}

async function serveFile(
  root: string,
  path: string,
  csp: string,
  range: string | null = null,
  only?: (filePath: string) => boolean,
): Promise<Response> {
  const filePath = await resolveInsideReal(root, path);
  if (filePath === null || (only !== undefined && !only(filePath))) {
    return new Response('Forbidden', { status: 403 });
  }
  if (filePath.toLowerCase().endsWith('.mp4')) return serveVideo(filePath, range, csp);
  try {
    const fileResponse = await net.fetch(pathToFileURL(filePath).toString());
    const headers = new Headers(fileResponse.headers);
    headers.set('Content-Security-Policy', csp);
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
      return serveFile(fontsRoot, url.pathname.slice('/fonts'.length), FONT_CSP, null, isFontFile);
    }
    // The user's fonts, for printing CVs that use them (only files inside that folder).
    if (url.pathname.startsWith('/user-fonts/')) {
      return serveFile(userFontsRoot, url.pathname.slice('/user-fonts'.length), FONT_CSP, null, isFontFile);
    }
    return serveFile(rendererRoot, url.pathname, PRODUCTION_CSP, request.headers.get('Range'));
  });
}
