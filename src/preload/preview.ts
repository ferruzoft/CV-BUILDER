import { contextBridge, ipcRenderer } from 'electron';
import type { PreviewApi } from '@shared/api';
import type { PreviewWindowContent } from '@shared/ipc-contract';
import type { IpcChannel, IpcEvent } from '@shared/ipc-channels';

// Literals, checked against the contract by their types: importing the constants would make the bundler share
// a chunk between the two preloads, and a sandboxed preload cannot load chunks (found by the E2E).
const RENDER: typeof IpcChannel.PreviewRender = 'preview:render';
const CURRENT: typeof IpcChannel.PreviewWindowCurrent = 'preview-window:current';
const CONTENT: typeof IpcEvent.PreviewWindowContent = 'preview-window:content';

/**
 * The preview window's bridge (ADR 0025): print a preview, read and follow what to show. Main also refuses
 * every other channel from this window, so the bridge is not the only guard.
 */
const api: PreviewApi = {
  renderPreview: (document, variant, themePatch) =>
    ipcRenderer.invoke(
      RENDER,
      themePatch === undefined ? { document, variant } : { document, variant, themePatch },
    ),
  currentContent: () => ipcRenderer.invoke(CURRENT),
  onContent: (callback) => {
    const listener = (_event: unknown, content: PreviewWindowContent): void => {
      callback(content);
    };
    ipcRenderer.on(CONTENT, listener);
    return () => {
      ipcRenderer.removeListener(CONTENT, listener);
    };
  },
};

contextBridge.exposeInMainWorld('previewApi', api);
