import { join } from 'node:path';
import { app, BrowserWindow, Menu } from 'electron';
import { IpcChannel } from '@shared/ipc-channels';
import { APP_ORIGIN } from '@shared/url-policy';
import { handleAppScheme, registerAppSchemeAsPrivileged } from './app-protocol';
import { createIpcRegistrar } from './ipc';
import { buildApplicationMenuTemplate } from './menu';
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

  if (devServerUrl !== undefined) {
    void window.loadURL(devServerUrl);
  } else {
    void window.loadURL(`${APP_ORIGIN}/index.html`);
  }
  return window;
}

function registerIpcHandlers(): void {
  const handle = createIpcRegistrar(devServerUrl);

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
