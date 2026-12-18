import { join } from 'node:path';
import { app, BrowserWindow, Menu } from 'electron';
import { IpcChannel, IpcEvent } from '@shared/ipc-channels';
import { APP_ORIGIN } from '@shared/url-policy';
import { handleAppScheme, registerAppSchemeAsPrivileged } from './app-protocol';
import { createIpcRegistrar } from './ipc';
import { buildApplicationMenuTemplate } from './menu';
import { registerProjectHandlers } from './project-handlers';
import { applySessionSecurity, hardenAllWebContents, openExternalSafely } from './security';

const devServerUrl = app.isPackaged ? undefined : process.env.ELECTRON_RENDERER_URL;

// Tests (and power users) can isolate all data in a different folder.
const userDataOverride = process.env.CV_BUILDER_USER_DATA;
if (userDataOverride !== undefined && userDataOverride !== '') {
  app.setPath('userData', userDataOverride);
}

// Every renderer is sandboxed, regardless of per-window options.
app.enableSandbox();
registerAppSchemeAsPrivileged();
hardenAllWebContents(devServerUrl);

function createMainWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    title: 'CV Builder',
    backgroundColor: '#f7f7f8',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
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
    },
  });

  window.once('ready-to-show', () => {
    window.show();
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

function registerIpcHandlers(): void {
  const handle = createIpcRegistrar(devServerUrl);

  handle(IpcChannel.AppFlushDone, (_request, event) => {
    pendingCloses.get(event.sender.id)?.();
    return { ok: true } as const;
  });

  registerProjectHandlers(handle);

  handle(IpcChannel.AppGetInfo, () => ({
    name: app.getName(),
    version: app.getVersion(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
    platform: process.platform,
    isPackaged: app.isPackaged,
  }));

  handle(IpcChannel.ShellOpenExternal, async ({ url }) => ({
    opened: await openExternalSafely(url),
  }));
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const [existing] = BrowserWindow.getAllWindows();
    if (existing) {
      if (existing.isMinimized()) existing.restore();
      existing.focus();
    }
  });

  void app.whenReady().then(() => {
    applySessionSecurity(devServerUrl);
    handleAppScheme(join(__dirname, '../renderer'));
    Menu.setApplicationMenu(Menu.buildFromTemplate(buildApplicationMenuTemplate(!app.isPackaged)));
    registerIpcHandlers();
    createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
