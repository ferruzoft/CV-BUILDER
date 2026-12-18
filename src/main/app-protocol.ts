import { pathToFileURL } from 'node:url';
import { net, protocol } from 'electron';
import { PRODUCTION_CSP } from '@shared/csp';
import { APP_HOST, APP_SCHEME } from '@shared/url-policy';
import { resolveInside } from './path-guard';

/** Must run before `app.whenReady()`. */
export function registerAppSchemeAsPrivileged(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: APP_SCHEME,
      privileges: { standard: true, secure: true, supportFetchAPI: true, codeCache: true },
    },
  ]);
}

/** Serves the built renderer from `rendererRoot` at `app://cv-builder/…` with a strict CSP header. */
export function handleAppScheme(rendererRoot: string): void {
  protocol.handle(APP_SCHEME, async (request) => {
    const url = new URL(request.url);
    if (url.host !== APP_HOST) return new Response('Not found', { status: 404 });
    const filePath = resolveInside(rendererRoot, url.pathname);
    if (filePath === null) return new Response('Forbidden', { status: 403 });
    try {
      const fileResponse = await net.fetch(pathToFileURL(filePath).toString());
      const headers = new Headers(fileResponse.headers);
      headers.set('Content-Security-Policy', PRODUCTION_CSP);
      headers.set('X-Content-Type-Options', 'nosniff');
      return new Response(fileResponse.body, { status: fileResponse.status, headers });
    } catch {
      return new Response('Not found', { status: 404 });
    }
  });
}
