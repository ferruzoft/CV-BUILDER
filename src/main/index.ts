import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { app, BrowserWindow, clipboard, Menu, nativeTheme } from 'electron';
import { IpcChannel, IpcEvent } from '@shared/ipc-channels';
import { APP_ORIGIN } from '@shared/url-policy';
import { handleAppScheme, registerAppSchemeAsPrivileged } from './app-protocol';
import { assignWindowRole, createIpcRegistrar } from './ipc';
import { PreviewWindowController } from './preview-window';
import { ManualWindowController } from './manual-window';
import { buildApplicationMenuTemplate } from './menu';
import { registerExportHandlers } from './export/export-handlers';
import { registerProjectHandlers } from './project-handlers';
import { isUiLanguage, type Preferences, type UiLanguage } from '@shared/preferences';
import { PreferencesStore } from './preferences';
import { builtinThemesDir, fontsDir, legalFiles, starterKitDir, userFontsDir } from './resources';
import { checkStartup } from './system/startup-check';
import { reportStartupProblems } from './system/startup-dialogs';
import { noteVersion, type VersionChange } from './system/version-marker';
import { messageLanguage } from '@shared/startup-messages';
import {
  applySessionSecurity,
  disconnectFromNetwork,
  hardenAllWebContents,
  openManualLink,
  secureWebPreferences,
} from './security';
import { openSplash, type Splash } from './splash-window';
import { testHook } from './test-hooks';

const devServerUrl = app.isPackaged ? undefined : process.env.ELECTRON_RENDERER_URL;

// Tests (and power users) can isolate all data in a different folder.
const userDataOverride = process.env.CV_BUILDER_USER_DATA;
if (userDataOverride !== undefined && userDataOverride !== '') {
  app.setPath('userData', userDataOverride);
}

// Visual regression tests render at a fixed scale so their snapshots do not depend on display settings.
const forcedScale = testHook('CV_BUILDER_E2E_SCALE');
if (forcedScale !== undefined && /^\d+(\.\d+)?$/.test(forcedScale)) {
  app.commandLine.appendSwitch('force-device-scale-factor', forcedScale);
}

// Offline by construction; the dev server is the only host the app ever needs.
if (devServerUrl === undefined) disconnectFromNetwork();

// Every renderer is sandboxed, regardless of per-window options.
app.enableSandbox();
registerAppSchemeAsPrivileged();
hardenAllWebContents(devServerUrl);

/** The main window is shown by then even if its page never reports it is ready: a loading screen must end. */
const SHOW_ANYWAY_MS = 20_000;

function createMainWindow(onShown?: () => void): BrowserWindow {
  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    title: 'CV Builder',
    // Matches --bg of the chosen appearance (global.css), so the window never flashes the other one.
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#111114' : '#f7f7f8',
    webPreferences: secureWebPreferences(join(__dirname, '../preload/index.js')),
  });
  assignWindowRole(window.webContents, 'main');

  let shown = false;
  const show = (): void => {
    if (shown || window.isDestroyed()) return;
    shown = true;
    clearTimeout(fallback);
    // Open maximized; width/height above are the size it restores to.
    window.maximize();
    window.show();
    onShown?.();
  };
  const fallback = setTimeout(show, SHOW_ANYWAY_MS);
  // Tests can make the start slow, to see the loading screen (ADR 0037).
  const slow = Number(testHook('CV_BUILDER_E2E_SLOW_START_MS') ?? 0);
  window.once('ready-to-show', () => {
    if (slow > 0) setTimeout(show, slow);
    else show();
  });
  window.once('closed', () => {
    clearTimeout(fallback);
  });
  guardCloseWithFlush(window);

  if (devServerUrl !== undefined) {
    void window.loadURL(devServerUrl);
  } else {
    void window.loadURL(`${APP_ORIGIN}/index.html`);
  }
  return window;
}

const FLUSH_TIMEOUT_MS = 3000;
/** webContents id → callback that lets the window close once pending changes are saved. */
const pendingCloses = new Map<number, () => void>();

/**
 * Autosave is debounced in the renderer. Before a window closes, ask the renderer to save
 * what is pending, then close (or close anyway after a timeout if the renderer is stuck).
 */
function guardCloseWithFlush(window: BrowserWindow): void {
  let allowClose = false;
  const contentsId = window.webContents.id;
  window.on('close', (event) => {
    if (allowClose || window.webContents.isCrashed()) return;
    event.preventDefault();
    if (pendingCloses.has(contentsId)) return;
    const finish = (): void => {
      clearTimeout(timer);
      pendingCloses.delete(contentsId);
      allowClose = true;
      if (!window.isDestroyed()) window.close();
    };
    const timer = setTimeout(finish, FLUSH_TIMEOUT_MS);
    pendingCloses.set(contentsId, finish);
    window.webContents.send(IpcEvent.FlushRequest);
  });
}

let mainWindow: BrowserWindow | null = null;

/** Another version opened this data before (ADR 0038): kept until the main window asks for it. */
let versionChange: VersionChange | null = null;

/** The interface language: the chosen one, else the system's (same rule as the renderer), else Spanish. */
function interfaceLanguage(preferences: Preferences): UiLanguage {
  if (preferences.language !== null) return preferences.language;
  const system = app.getLocale().slice(0, 2);
  return isUiLanguage(system) ? system : 'es';
}

function applyMenu(language: UiLanguage): void {
  Menu.setApplicationMenu(
    // Menu commands act on the CV in the main window, also when the preview window has the focus.
    Menu.buildFromTemplate(
      buildApplicationMenuTemplate(!app.isPackaged, language, (channel, command) => {
        if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(channel, command);
      }),
    ),
  );
}

/**
 * E2E tests start every app with a fresh profile; CV_BUILDER_E2E_SKIP_INTRO=1 makes the first-run setup and
 * the tour offer behave as already seen, without writing it (ADR 0019).
 */
const skipIntro = testHook('CV_BUILDER_E2E_SKIP_INTRO') === '1';
const forRenderer = (preferences: Preferences): Preferences =>
  skipIntro ? { ...preferences, tutorialDone: true } : preferences;

/** The window's own background (seen while resizing) follows the appearance in use. */
function syncWindowBackground(): void {
  mainWindow?.setBackgroundColor(nativeTheme.shouldUseDarkColors ? '#111114' : '#f7f7f8');
  previewWindow?.syncBackground();
  manualWindow?.syncBackground();
}

/** The user manual window (ADR 0027). */
let manualWindow: ManualWindowController | null = null;

/** The preview window (ADR 0025); created once the app is ready. */
let previewWindow: PreviewWindowController | null = null;
let exportHandlers: { dispose(): void } | null = null;

function openMainWindow(splash?: Splash): void {
  const window = createMainWindow(() => splash?.close());
  mainWindow = window;
  window.on('closed', () => {
    mainWindow = null;
    // The preview shows the main window's document: it closes with it.
    previewWindow?.close();
    manualWindow?.close();
    // The hidden print window would otherwise keep the app alive (window-all-closed never fires).
    exportHandlers?.dispose();
  });
}

function registerIpcHandlers(preferences: PreferencesStore): void {
  const handle = createIpcRegistrar(devServerUrl);

  handle(IpcChannel.AppFlushDone, (_request, event) => {
    pendingCloses.get(event.sender.id)?.();
    return { ok: true } as const;
  });

  registerProjectHandlers(handle);
  exportHandlers = registerExportHandlers(handle);

  handle(IpcChannel.AppGetInfo, () => ({
    name: app.getName(),
    version: app.getVersion(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
    platform: process.platform,
    isPackaged: app.isPackaged,
  }));

  handle(IpcChannel.AppTakeVersionChange, () => {
    const change = versionChange;
    versionChange = null;
    return { change, portable: process.env.PORTABLE_EXECUTABLE_FILE !== undefined };
  });

  handle(IpcChannel.PreferencesGet, () => forRenderer(preferences.get()));
  handle(IpcChannel.PreferencesSet, async (patch) => {
    const saved = await preferences.update(patch);
    // Chromium follows it: prefers-color-scheme in the page, and native parts of the window.
    nativeTheme.themeSource = saved.appearance;
    syncWindowBackground();
    if (patch.language !== undefined) applyMenu(interfaceLanguage(saved));
    return forRenderer(saved);
  });

  handle(IpcChannel.AppGetLegal, async () => {
    const files = legalFiles();
    const read = (path: string) => readFile(path, 'utf8').catch(() => null);
    return { license: await read(files.license), notices: await read(files.notices) };
  });

  // Pages have no clipboard permission: the few texts to copy go through here, and nothing is ever read.
  handle(IpcChannel.ClipboardWriteText, async ({ text }) => {
    await clipboard.writeText(text);
    return { ok: true };
  });

  // Only the manual window opens links in the browser (ADR 0027), and only those of its pages (SA-20261223-13).
  handle(IpcChannel.ShellOpenExternal, async ({ url }) => ({ opened: await openManualLink(url) }), [
    'manual',
  ]);

  // The user manual (ADR 0027): in the interface language, at the start or at a chapter.
  const manual = new ManualWindowController(app.getPath('userData'), devServerUrl);
  manualWindow = manual;
  handle(IpcChannel.ManualOpen, async ({ chapter }) => {
    await manual.open({ language: interfaceLanguage(preferences.get()), chapter: chapter ?? null });
    return { ok: true };
  });
  handle(IpcChannel.ManualCurrent, () => manual.current(), ['manual']);

  // The preview window (ADR 0025): opened and fed by the main window; it only asks for the last content.
  const preview = new PreviewWindowController(app.getPath('userData'), devServerUrl, (open) => {
    if (mainWindow && !mainWindow.isDestroyed())
      mainWindow.webContents.send(IpcEvent.PreviewWindowState, { open });
  });
  previewWindow = preview;
  handle(IpcChannel.PreviewWindowOpen, async () => {
    await preview.open();
    return { ok: true };
  });
  handle(IpcChannel.PreviewWindowPublish, (content) => ({ delivered: preview.publish(content) }));
  handle(IpcChannel.PreviewWindowCurrent, () => preview.current(), ['preview']);
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  void app.whenReady().then(async () => {
    // Before any window: the first paint already uses the chosen appearance (ADR 0018).
    const preferences = new PreferencesStore(join(app.getPath('userData'), 'preferences.json'));
    nativeTheme.themeSource = (await preferences.load()).appearance;
    // On "System", the operating system can switch while the app runs.
    nativeTheme.on('updated', syncWindowBackground);
    applySessionSecurity(devServerUrl);
    handleAppScheme(join(__dirname, '../renderer'), fontsDir(), userFontsDir());
    // On screen as early as possible: the rest of the start happens behind it (ADR 0037).
    const splash = openSplash(interfaceLanguage(preferences.get()));
    applyMenu(interfaceLanguage(preferences.get()));
    registerIpcHandlers(preferences);
    // What can still fail on this computer (ADR 0028): told in the person's language, before any window.
    // A failure of the check itself must not keep the app from starting: it opens as before.
    const minFree = Number(testHook('CV_BUILDER_E2E_MIN_FREE_BYTES'));
    const proceed = await checkStartup({
      dataDir: join(app.getPath('userData'), 'data'),
      resourceDirs: [builtinThemesDir(), fontsDir(), starterKitDir()],
      ...(Number.isFinite(minFree) && minFree > 0 ? { minFreeBytes: minFree } : {}),
    })
      .then((problems) => {
        if (problems.length > 0) splash.hide();
        const chosen = preferences.get().language;
        const language = messageLanguage([chosen, ...app.getPreferredSystemLanguages(), app.getLocale()]);
        return reportStartupProblems(problems, language);
      })
      .catch(() => true);
    if (!proceed) {
      splash.close();
      app.quit();
      return;
    }
    versionChange = await noteVersion(app.getPath('userData'), app.getVersion()).catch(() => null);
    openMainWindow(splash);

    app.on('activate', () => {
      if (mainWindow === null) openMainWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
