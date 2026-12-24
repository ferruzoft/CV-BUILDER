import { app, session, shell, type WebContents } from 'electron';
import { developmentCsp } from '@shared/csp';
import { manualLink } from '@shared/manual-links';
import { externalUrl, isAppUrl, isDevServerUrl } from '@shared/url-policy';

/**
 * Electron security baseline (https://www.electronjs.org/docs/latest/tutorial/security).
 * See docs/adr/0005-electron-security-baseline.md for the full checklist.
 */
export function applySessionSecurity(devServerUrl: string | undefined): void {
  const ses = session.defaultSession;

  // 1. Deny every permission request (camera, geolocation, notifications…).
  ses.setPermissionRequestHandler((_wc, _permission, callback) => {
    callback(false);
  });
  ses.setPermissionCheckHandler(() => false);

  // 2. No remote content: cancel every network request that is not the dev server.
  const devOrigin = devServerUrl ? new URL(devServerUrl).origin : undefined;
  ses.webRequest.onBeforeRequest(
    { urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] },
    (details, callback) => {
      // Compared as origins: `http://localhost:5173.example` is not the dev server (SA-20261223-17).
      const allowed = devOrigin !== undefined && isDevServerUrl(details.url, devOrigin);
      callback({ cancel: !allowed });
    },
  );

  // 3. Development only: the dev server is plain HTTP, so send the CSP as a header.
  if (devOrigin !== undefined) {
    const csp = developmentCsp(devOrigin);
    ses.webRequest.onHeadersReceived({ urls: [`${devOrigin}/*`] }, (details, callback) => {
      callback({
        responseHeaders: { ...details.responseHeaders, 'Content-Security-Policy': [csp] },
      });
    });
  }
}

/**
 * The webPreferences of every app window (main and preview, ADR 0025): one definition, so a second window can
 * never be weaker than the first.
 */
export function secureWebPreferences(preload?: string): Electron.WebPreferences {
  return {
    ...(preload !== undefined ? { preload } : {}),
    contextIsolation: true,
    sandbox: true,
    nodeIntegration: false,
    nodeIntegrationInWorker: false,
    nodeIntegrationInSubFrames: false,
    webSecurity: true,
    allowRunningInsecureContent: false,
    experimentalFeatures: false,
    webviewTag: false,
    navigateOnDragDrop: false,
    spellcheck: true,
  };
}

/** Opens a URL in the OS only when it is `https:` or a plain `mailto:`, as the parser normalized it. */
export async function openExternalSafely(url: string): Promise<boolean> {
  const href = externalUrl(url);
  if (href === null) return false;
  await shell.openExternal(href);
  return true;
}

/** Opens one of the addresses written in the manual; any other could carry data out (SA-20261223-13). */
export async function openManualLink(url: string): Promise<boolean> {
  const href = manualLink(url);
  return href !== null && (await openExternalSafely(href));
}

/** For the manual window: a middle click on a link asks for a new window, and the browser opens it instead. */
export function openManualLinksInBrowser(contents: WebContents): void {
  contents.setWindowOpenHandler(({ url }) => {
    void openManualLink(url).catch(() => false);
    return { action: 'deny' };
  });
}

function hardenWebContents(contents: WebContents, devServerUrl: string | undefined): void {
  // `window.open` and target=_blank open nothing, not even the browser: an address can carry the CV out
  // (SA-20261223-13). The manual, the only window with links, adds its own handler (`openManualLinksInBrowser`).
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));

  const blockForeignNavigation = (event: Electron.Event, url: string): void => {
    if (!isAppUrl(url, devServerUrl)) event.preventDefault();
  };
  contents.on('will-navigate', blockForeignNavigation);
  contents.on('will-redirect', blockForeignNavigation);
  contents.on('will-frame-navigate', (details) => {
    if (!isAppUrl(details.url, devServerUrl)) details.preventDefault();
  });

  // No <webview> tags, ever.
  contents.on('will-attach-webview', (event) => {
    event.preventDefault();
  });
}

export function hardenAllWebContents(devServerUrl: string | undefined): void {
  app.on('web-contents-created', (_event, contents) => {
    hardenWebContents(contents, devServerUrl);
  });
}
