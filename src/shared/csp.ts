/**
 * Content-Security-Policy for the renderer. No remote origins are ever allowed:
 * the app is offline-first and must not load or send anything over the network.
 */
const BASE_DIRECTIVES: Record<string, string> = {
  'default-src': "'self'",
  'script-src': "'self'",
  // Inline styles are needed by the live preview (theme tokens as CSS variables).
  'style-src': "'self' 'unsafe-inline'",
  'img-src': "'self' data: blob:",
  'font-src': "'self' data:",
  'connect-src': "'self'",
  'worker-src': "'self' blob:",
  'object-src': "'none'",
  'base-uri': "'none'",
  'form-action': "'none'",
  'frame-ancestors': "'none'",
};

function serialize(directives: Record<string, string>): string {
  return Object.entries(directives)
    .map(([key, value]) => `${key} ${value}`)
    .join('; ');
}

/** Sent as an HTTP header by the app:// protocol handler. */
export const PRODUCTION_CSP = serialize(BASE_DIRECTIVES);

/** Same policy for the <meta> tag: `frame-ancestors` is only valid as a header, so it is omitted. */
export const PRODUCTION_META_CSP = serialize(
  Object.fromEntries(Object.entries(BASE_DIRECTIVES).filter(([key]) => key !== 'frame-ancestors')),
);

/** Development only: Vite serves from localhost, injects an inline React-refresh preamble and uses a websocket for HMR. */
export function developmentCsp(devServerOrigin: string): string {
  const wsOrigin = devServerOrigin.replace(/^http/, 'ws');
  return serialize({
    ...BASE_DIRECTIVES,
    'script-src': `'self' 'unsafe-inline' ${devServerOrigin}`,
    'connect-src': `'self' ${devServerOrigin} ${wsOrigin}`,
  });
}
