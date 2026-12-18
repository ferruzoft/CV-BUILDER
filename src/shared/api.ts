import type { ExportFormat } from '@core/export/formats';
import type { CvDocument } from '@core/model/schema';
import type { Variant } from '@core/variants/schema';
import type { IpcChannel } from './ipc-channels';
import type { IpcResponse } from './ipc-contract';

type R<C extends IpcChannel> = Promise<IpcResponse<C>>;

/**
 * The only surface the renderer can use to talk to the main process.
 * Exposed by the preload as `window.cvApi` through contextBridge.
 */
export interface CvApi {
  getAppInfo(): R<typeof IpcChannel.AppGetInfo>;
  openExternal(url: string): R<typeof IpcChannel.ShellOpenExternal>;

  loadProject(): R<typeof IpcChannel.ProjectLoad>;
  saveProject(document: CvDocument): R<typeof IpcChannel.ProjectSave>;
  importProject(source: 'dialog' | 'seedCandidate'): R<typeof IpcChannel.ProjectImport>;
  createEmptyProject(locales?: string[]): R<typeof IpcChannel.ProjectCreateEmpty>;
  revealDataFolder(): R<typeof IpcChannel.ProjectRevealDataFolder>;

  listThemes(): R<typeof IpcChannel.ThemesList>;
  renderPreview(document: CvDocument, variant: Variant): R<typeof IpcChannel.PreviewRender>;
  exportCv(request: {
    document: CvDocument;
    variant: Variant;
    format: ExportFormat;
    fileName: string;
  }): R<typeof IpcChannel.ExportRun>;
  revealExport(path: string): R<typeof IpcChannel.ExportReveal>;

  /** Called when the window is closing; the callback must save and resolve. Returns an unsubscribe. */
  onFlushRequest(callback: () => Promise<void>): () => void;
}
