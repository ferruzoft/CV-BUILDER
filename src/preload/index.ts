import { contextBridge, ipcRenderer } from 'electron';
import type { CvApi } from '@shared/api';
import { IpcChannel, IpcEvent } from '@shared/ipc-channels';

/**
 * Minimal, typed bridge. Never expose `ipcRenderer` itself or generic
 * send/invoke helpers: each capability is one explicit function.
 */
const api: CvApi = {
  getAppInfo: () => ipcRenderer.invoke(IpcChannel.AppGetInfo),
  getLegal: () => ipcRenderer.invoke(IpcChannel.AppGetLegal),
  takeVersionChange: () => ipcRenderer.invoke(IpcChannel.AppTakeVersionChange),
  getPreferences: () => ipcRenderer.invoke(IpcChannel.PreferencesGet),
  setPreferences: (patch) => ipcRenderer.invoke(IpcChannel.PreferencesSet, patch),

  copyText: (text) => ipcRenderer.invoke(IpcChannel.ClipboardWriteText, { text }),

  loadProject: () => ipcRenderer.invoke(IpcChannel.ProjectLoad),
  saveProject: (document) => ipcRenderer.invoke(IpcChannel.ProjectSave, { document }),
  importProject: (source) => ipcRenderer.invoke(IpcChannel.ProjectImport, { source }),
  saveStarterKit: (language) => ipcRenderer.invoke(IpcChannel.StarterKitSave, { language }),
  createEmptyProject: (locales) =>
    ipcRenderer.invoke(IpcChannel.ProjectCreateEmpty, locales === undefined ? {} : { locales }),
  revealDataFolder: () => ipcRenderer.invoke(IpcChannel.ProjectRevealDataFolder),
  exportProjectZip: () => ipcRenderer.invoke(IpcChannel.ProjectExportZip),
  importProjectZip: () => ipcRenderer.invoke(IpcChannel.ProjectImportZip),
  listBackups: () => ipcRenderer.invoke(IpcChannel.BackupsList),
  createBackup: () => ipcRenderer.invoke(IpcChannel.BackupsCreate),
  restoreBackup: (name) => ipcRenderer.invoke(IpcChannel.BackupsRestore, { name }),
  onAppCommand: (callback) => {
    const listener = (_event: unknown, command: unknown): void => {
      if (
        command === 'home' ||
        command === 'tutorial' ||
        command === 'previewWindow' ||
        command === 'manual'
      ) {
        callback(command);
      }
    };
    ipcRenderer.on(IpcEvent.AppCommand, listener);
    return () => {
      ipcRenderer.removeListener(IpcEvent.AppCommand, listener);
    };
  },
  onHistoryCommand: (callback) => {
    const listener = (_event: unknown, command: unknown): void => {
      if (command === 'undo' || command === 'redo') callback(command);
    };
    ipcRenderer.on(IpcEvent.HistoryCommand, listener);
    return () => {
      ipcRenderer.removeListener(IpcEvent.HistoryCommand, listener);
    };
  },

  listThemes: () => ipcRenderer.invoke(IpcChannel.ThemesList),
  saveTheme: (request) => ipcRenderer.invoke(IpcChannel.ThemesSave, request),
  importTheme: () => ipcRenderer.invoke(IpcChannel.ThemesImport),
  exportTheme: (themeId) => ipcRenderer.invoke(IpcChannel.ThemesExport, { themeId }),
  addFont: () => ipcRenderer.invoke(IpcChannel.FontsAdd),
  deleteFont: (family) => ipcRenderer.invoke(IpcChannel.FontsDelete, { family }),
  addIcon: (details) => ipcRenderer.invoke(IpcChannel.IconsAdd, details),
  updateIcon: (id, details) => ipcRenderer.invoke(IpcChannel.IconsUpdate, { ...details, id }),
  deleteIcon: (id) => ipcRenderer.invoke(IpcChannel.IconsDelete, { id }),
  deleteTheme: (themeId) => ipcRenderer.invoke(IpcChannel.ThemesDelete, { themeId }),
  openThemesFolder: () => ipcRenderer.invoke(IpcChannel.ThemesOpenFolder),
  renderPreview: (document, variant, themePatch) =>
    ipcRenderer.invoke(
      IpcChannel.PreviewRender,
      themePatch === undefined ? { document, variant } : { document, variant, themePatch },
    ),
  openPreviewWindow: () => ipcRenderer.invoke(IpcChannel.PreviewWindowOpen),
  openManual: (chapter) =>
    ipcRenderer.invoke(IpcChannel.ManualOpen, chapter === undefined ? {} : { chapter }),
  publishPreviewWindow: (content) => ipcRenderer.invoke(IpcChannel.PreviewWindowPublish, content),
  onPreviewWindowState: (callback) => {
    const listener = (_event: unknown, state: { open?: unknown }): void => {
      callback({ open: state.open === true });
    };
    ipcRenderer.on(IpcEvent.PreviewWindowState, listener);
    return () => {
      ipcRenderer.removeListener(IpcEvent.PreviewWindowState, listener);
    };
  },
  exportCv: (request) => ipcRenderer.invoke(IpcChannel.ExportRun, request),
  revealExport: (path) => ipcRenderer.invoke(IpcChannel.ExportReveal, { path }),
  exportBatch: (request) => ipcRenderer.invoke(IpcChannel.ExportBatch, request),
  cancelExportBatch: () => ipcRenderer.invoke(IpcChannel.ExportBatchCancel),
  onExportProgress: (callback) => {
    // Only plain data crosses the bridge: copy the fields the renderer needs.
    const listener = (
      _event: unknown,
      p: { done: number; total: number; fileName: string; status: 'saved' | 'error' },
    ): void => {
      callback({ done: p.done, total: p.total, fileName: p.fileName, status: p.status });
    };
    ipcRenderer.on(IpcEvent.ExportProgress, listener);
    return () => {
      ipcRenderer.removeListener(IpcEvent.ExportProgress, listener);
    };
  },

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
