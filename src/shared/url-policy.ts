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

/** Only `https:` and `mailto:` may be handed to the OS (shell.openExternal). */
export function isAllowedExternalUrl(url: string): boolean {
  const parsed = parse(url);
  if (!parsed || !EXTERNAL_PROTOCOLS.has(parsed.protocol)) return false;
  if (parsed.protocol === 'https:') {
    // Reject embedded credentials (https://user:pass@host) and empty hosts.
    if (parsed.username !== '' || parsed.password !== '' || parsed.hostname === '') return false;
  }
  if (parsed.protocol === 'mailto:' && parsed.pathname.trim() === '') return false;
  return true;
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
