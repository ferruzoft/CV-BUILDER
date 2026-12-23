/**
 * Pure URL policies shared by the main process (enforcement) and the renderer (UI hints).
 * No Electron imports here so they can be unit-tested in plain Node.
 */

/** Custom privileged scheme used to serve the packaged renderer (avoids `file://`). */
export const APP_SCHEME = 'app';
export const APP_HOST = 'cv-builder';
export const APP_ORIGIN = `${APP_SCHEME}://${APP_HOST}`;

const EXTERNAL_PROTOCOLS = new Set(['https:', 'mailto:']);

function parse(url: string): URL | null {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

/** One plain address after `mailto:`: no spaces, no list, no parameters such as `?attach=` (SA-20261223-13). */
const PLAIN_MAILTO = /^mailto:[^\s@<>()[\]\\,;:"?&/%]+@[^\s@<>()[\]\\,;:"?&/%]+$/i;

/**
 * The address to hand the OS (shell.openExternal), normalized by the URL parser, or null when it may not go:
 * only `https:` without credentials, and `mailto:` with one plain address.
 */
export function externalUrl(url: string): string | null {
  const parsed = parse(url.trim());
  if (!parsed || !EXTERNAL_PROTOCOLS.has(parsed.protocol)) return null;
  if (parsed.protocol === 'https:') {
    // Reject embedded credentials (https://user:pass@host) and empty hosts.
    if (parsed.username !== '' || parsed.password !== '' || parsed.hostname === '') return null;
  }
  if (parsed.protocol === 'mailto:' && !PLAIN_MAILTO.test(parsed.href)) return null;
  return parsed.href;
}

/** Only `https:` and `mailto:` may be handed to the OS (shell.openExternal). */
export function isAllowedExternalUrl(url: string): boolean {
  return externalUrl(url) !== null;
}

/** True when `url` is on the dev server's own origin (http or its HMR websocket), compared as origins. */
export function isDevServerUrl(url: string, devServerOrigin: string): boolean {
  const parsed = parse(url);
  const dev = parse(devServerOrigin);
  if (!parsed || !dev) return false;
  const ws = `${dev.protocol === 'https:' ? 'wss:' : 'ws:'}//${dev.host}`;
  return parsed.origin === dev.origin || `${parsed.protocol}//${parsed.host}` === ws;
}

/**
 * True when `url` belongs to the app itself: the packaged `app://cv-builder` origin,
 * or (development only) the Vite dev server origin.
 */
export function isAppUrl(url: string, devServerOrigin?: string): boolean {
  const parsed = parse(url);
  if (!parsed) return false;
  if (parsed.protocol === `${APP_SCHEME}:` && parsed.host === APP_HOST) return true;
  if (devServerOrigin !== undefined) {
    const dev = parse(devServerOrigin);
    if (dev?.origin === parsed.origin) return true;
  }
  return false;
}
