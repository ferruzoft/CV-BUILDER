import { contextBridge, ipcRenderer } from 'electron';
import type { CvApi } from '@shared/api';
import { IpcChannel } from '@shared/ipc-channels';

/**
 * Minimal, typed bridge. Never expose `ipcRenderer` itself or generic
 * send/invoke helpers: each capability is one explicit function.
 */
const api: CvApi = {
  getAppInfo: () => ipcRenderer.invoke(IpcChannel.AppGetInfo),
  openExternal: (url: string) => ipcRenderer.invoke(IpcChannel.ShellOpenExternal, { url }),
};

contextBridge.exposeInMainWorld('cvApi', api);
