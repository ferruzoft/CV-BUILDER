import { app, BrowserWindow, nativeTheme } from 'electron';
import type { UiLanguage } from '@shared/preferences';
import { putRenderDocument } from './app-protocol';
import { secureWebPreferences } from './security';
import { splashHtml, SPLASH_SIZE } from './splash-html';

export interface Splash {
  /** Out of the way while a startup problem is shown. The window stays alive, so the app does not quit. */
  hide(): void;
  /** Gone for good: the main window is on screen. */
  close(): void;
}

/**
 * How long the app may take before the loading screen shows. A usual start (about 0.6 s from here) would only
 * make it flicker; a slow one, or the first after installing, gets it.
 */
const SHOW_AFTER_MS = 1000;

/**
 * The loading screen (ADR 0037): a small window shown while the main one is being prepared. It has no bridge to the
 * app and its page may run no scripts (RENDER_CSP). It cannot be closed by hand: as the only window, that would
 * quit the app half-started.
 */
export function openSplash(language: UiLanguage): Splash {
  const dark = nativeTheme.shouldUseDarkColors;
  const window = new BrowserWindow({
    ...SPLASH_SIZE,
    show: false,
    center: true,
    frame: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    closable: false,
    title: 'CV Builder',
    backgroundColor: dark ? '#111114' : '#f7f7f8',
    webPreferences: { ...secureWebPreferences(), spellcheck: false },
  });
  const page = putRenderDocument(splashHtml(language, dark));
  let wanted = true;
  const showIfWanted = (): void => {
    if (wanted && !window.isDestroyed()) window.show();
  };
  const loaded = new Promise<void>((resolve) => {
    window.once('ready-to-show', () => {
      resolve();
    });
  });
  const waited = new Promise<void>((resolve) => setTimeout(resolve, SHOW_AFTER_MS));
  void Promise.all([loaded, waited]).then(showIfWanted);
  // A loading screen that fails to load is not worth stopping the app for.
  void window.loadURL(page.url).catch(() => undefined);
  const close = (): void => {
    wanted = false;
    page.release();
    app.off('before-quit', close);
    if (!window.isDestroyed()) window.destroy();
  };
  // A window that cannot be closed would cancel quitting the app.
  app.on('before-quit', close);
  return {
    hide() {
      wanted = false;
      if (!window.isDestroyed()) window.hide();
    },
    close,
  };
}
