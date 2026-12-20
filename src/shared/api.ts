import type { ExportFormat } from '@core/export/formats';
import type { CvDocument } from '@core/model/schema';
import type { ThemePatch } from '@core/themes/manifest';
import type { Variant } from '@core/variants/schema';
import type { IpcChannel } from './ipc-channels';
import type { AppCommand, UiLanguage } from './preferences';
import type { IpcRequest, IpcResponse } from './ipc-contract';

type R<C extends IpcChannel> = Promise<IpcResponse<C>>;

/** Name and unit names of a rating icon (ADR 0024). */
export type IconDetails = IpcRequest<typeof IpcChannel.IconsAdd>;

/**
 * The only surface the renderer can use to talk to the main process.
 * Exposed by the preload as `window.cvApi` through contextBridge.
 */
export interface CvApi {
  getAppInfo(): R<typeof IpcChannel.AppGetInfo>;
  getLegal(): R<typeof IpcChannel.AppGetLegal>;
  getPreferences(): R<typeof IpcChannel.PreferencesGet>;
  setPreferences(patch: IpcRequest<typeof IpcChannel.PreferencesSet>): R<typeof IpcChannel.PreferencesSet>;
  openExternal(url: string): R<typeof IpcChannel.ShellOpenExternal>;

  loadProject(): R<typeof IpcChannel.ProjectLoad>;
  saveProject(document: CvDocument): R<typeof IpcChannel.ProjectSave>;
  importProject(source: 'dialog' | 'seedCandidate'): R<typeof IpcChannel.ProjectImport>;
  saveStarterKit(language: UiLanguage): R<typeof IpcChannel.StarterKitSave>;
  createEmptyProject(locales?: string[]): R<typeof IpcChannel.ProjectCreateEmpty>;
  revealDataFolder(): R<typeof IpcChannel.ProjectRevealDataFolder>;
  /** The whole project (cv.json + user themes) as a zip; main asks where to save it. */
  exportProjectZip(): R<typeof IpcChannel.ProjectExportZip>;
  importProjectZip(): R<typeof IpcChannel.ProjectImportZip>;
  listBackups(): R<typeof IpcChannel.BackupsList>;
  createBackup(): R<typeof IpcChannel.BackupsCreate>;
  restoreBackup(name: string): R<typeof IpcChannel.BackupsRestore>;
  /** Undo/Redo chosen in the native Edit menu (or its shortcuts). Returns an unsubscribe. */
  onHistoryCommand(callback: (command: 'undo' | 'redo') => void): () => void;
  onAppCommand(callback: (command: AppCommand) => void): () => void;

  listThemes(): R<typeof IpcChannel.ThemesList>;
  saveTheme(request: {
    themeId: string;
    patch: ThemePatch;
    mode: 'update' | 'new';
    name?: string;
  }): R<typeof IpcChannel.ThemesSave>;
  importTheme(): R<typeof IpcChannel.ThemesImport>;
  exportTheme(themeId: string): R<typeof IpcChannel.ThemesExport>;
  addFont(): R<typeof IpcChannel.FontsAdd>;
  deleteFont(family: string): R<typeof IpcChannel.FontsDelete>;
  /** Picks an SVG file and adds it as a rating icon with this name and unit names (ADR 0024). */
  addIcon(details: IconDetails): R<typeof IpcChannel.IconsAdd>;
  updateIcon(id: string, details: IconDetails): R<typeof IpcChannel.IconsUpdate>;
  deleteIcon(id: string): R<typeof IpcChannel.IconsDelete>;
  deleteTheme(themeId: string): R<typeof IpcChannel.ThemesDelete>;
  openThemesFolder(): R<typeof IpcChannel.ThemesOpenFolder>;
  renderPreview(
    document: CvDocument,
    variant: Variant,
    themePatch?: ThemePatch,
  ): R<typeof IpcChannel.PreviewRender>;
  exportCv(request: {
    document: CvDocument;
    variant: Variant;
    format: ExportFormat;
    fileName: string;
    themePatch?: ThemePatch;
  }): R<typeof IpcChannel.ExportRun>;
  revealExport(path: string): R<typeof IpcChannel.ExportReveal>;
  /** Exports many files into one folder chosen in main; progress arrives through onExportProgress. */
  exportBatch(request: IpcRequest<typeof IpcChannel.ExportBatch>): R<typeof IpcChannel.ExportBatch>;
  cancelExportBatch(): R<typeof IpcChannel.ExportBatchCancel>;
  /** Returns an unsubscribe function. */
  onExportProgress(
    callback: (progress: {
      done: number;
      total: number;
      fileName: string;
      status: 'saved' | 'error';
    }) => void,
  ): () => void;

  /** Called when the window is closing; the callback must save and resolve. Returns an unsubscribe. */
  onFlushRequest(callback: () => Promise<void>): () => void;
}
