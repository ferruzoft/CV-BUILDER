import { contextBridge, ipcRenderer } from 'electron';
import type { CvApi } from '@shared/api';
import { IpcChannel, IpcEvent } from '@shared/ipc-channels';

/**
 * Minimal, typed bridge. Never expose `ipcRenderer` itself or generic
 * send/invoke helpers: each capability is one explicit function.
 */
const api: CvApi = {
  getAppInfo: () => ipcRenderer.invoke(IpcChannel.AppGetInfo),
  openExternal: (url) => ipcRenderer.invoke(IpcChannel.ShellOpenExternal, { url }),

  loadProject: () => ipcRenderer.invoke(IpcChannel.ProjectLoad),
  saveProject: (document) => ipcRenderer.invoke(IpcChannel.ProjectSave, { document }),
  importProject: (source) => ipcRenderer.invoke(IpcChannel.ProjectImport, { source }),
  createEmptyProject: (locales) =>
    ipcRenderer.invoke(IpcChannel.ProjectCreateEmpty, locales === undefined ? {} : { locales }),
  revealDataFolder: () => ipcRenderer.invoke(IpcChannel.ProjectRevealDataFolder),

  onFlushRequest: (callback) => {
    const listener = (): void => {
      void callback()
        .catch(() => undefined)
        .finally(() => ipcRenderer.invoke(IpcChannel.AppFlushDone));
    };
    ipcRenderer.on(IpcEvent.FlushRequest, listener);
    return () => {
      ipcRenderer.removeListener(IpcEvent.FlushRequest, listener);
    };
  },
};

contextBridge.exposeInMainWorld('cvApi', api);
