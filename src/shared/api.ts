import type { ExportFormat } from '@core/export/formats';
import type { CvDocument } from '@core/model/schema';
import type { ThemePatch } from '@core/themes/manifest';
import type { Variant } from '@core/variants/schema';
import type { IpcChannel } from './ipc-channels';
import type { AppCommand, UiLanguage } from './preferences';
import type { IpcRequest, IpcResponse, PreviewWindowContent } from './ipc-contract';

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
  /** The version change to tell the person about, once: later calls answer null. */
  takeVersionChange(): R<typeof IpcChannel.AppTakeVersionChange>;
  getPreferences(): R<typeof IpcChannel.PreferencesGet>;
  setPreferences(patch: IpcRequest<typeof IpcChannel.PreferencesSet>): R<typeof IpcChannel.PreferencesSet>;

  /** Puts text on the clipboard; there is no way to read it. */
  copyText(text: string): R<typeof IpcChannel.ClipboardWriteText>;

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
  /** Opens the preview window, or brings it to the front (ADR 0025). */
  openPreviewWindow(): R<typeof IpcChannel.PreviewWindowOpen>;
  /** What the preview window must show now. */
  publishPreviewWindow(content: PreviewWindowContent): R<typeof IpcChannel.PreviewWindowPublish>;
  /** The preview window opened or closed. Returns an unsubscribe function. */
  onPreviewWindowState(callback: (state: { open: boolean }) => void): () => void;
  /** Opens the user manual in its own window, in the interface language (ADR 0027). */
  openManual(chapter?: string): R<typeof IpcChannel.ManualOpen>;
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

/**
 * The preview window's whole bridge (ADR 0025, exposed as `window.previewApi` by its own preload): it prints
 * previews and receives what to show — nothing else of the app is reachable from it.
 */
export interface PreviewApi {
  renderPreview(
    document: CvDocument,
    variant: Variant,
    themePatch?: ThemePatch,
  ): R<typeof IpcChannel.PreviewRender>;
  /** The last content the main window published, or null. */
  currentContent(): R<typeof IpcChannel.PreviewWindowCurrent>;
  /** New content to show. Returns an unsubscribe function. */
  onContent(callback: (content: PreviewWindowContent) => void): () => void;
}

/** The manual window's whole bridge (ADR 0027, `window.manualApi`): what to show, and links to the browser. */
export interface ManualApi {
  current(): R<typeof IpcChannel.ManualCurrent>;
  /** Show another language or chapter (the window was opened again). Returns an unsubscribe function. */
  onShow(callback: (view: { language: UiLanguage; chapter: string | null }) => void): () => void;
  /** Opens an https link in the system browser. */
  openExternal(url: string): R<typeof IpcChannel.ShellOpenExternal>;
}
