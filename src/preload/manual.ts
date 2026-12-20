import { contextBridge, ipcRenderer } from 'electron';
import type { ManualApi } from '@shared/api';
import type { IpcChannel, IpcEvent } from '@shared/ipc-channels';
import type { UiLanguage } from '@shared/preferences';

// Literals typed against the contract: importing the constants would make the bundler share a chunk between
// preloads, and a sandboxed preload cannot load chunks (ADR 0025).
const CURRENT: typeof IpcChannel.ManualCurrent = 'manual:current';
const OPEN_EXTERNAL: typeof IpcChannel.ShellOpenExternal = 'shell:open-external';
const SHOW: typeof IpcEvent.ManualShow = 'manual:show';

/** The manual window's bridge (ADR 0027). Main refuses every other channel from this window as well. */
const api: ManualApi = {
  current: () => ipcRenderer.invoke(CURRENT),
  onShow: (callback) => {
    const listener = (_event: unknown, view: { language: UiLanguage; chapter: string | null }): void => {
      callback({ language: view.language, chapter: view.chapter });
    };
    ipcRenderer.on(SHOW, listener);
    return () => {
      ipcRenderer.removeListener(SHOW, listener);
    };
  },
  openExternal: (url) => ipcRenderer.invoke(OPEN_EXTERNAL, { url }),
};

contextBridge.exposeInMainWorld('manualApi', api);
