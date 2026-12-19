/**
 * IPC channel names. Kept free of runtime dependencies so the sandboxed preload
 * can import it without bundling Zod. Schemas live in ./ipc-contract.ts (main only).
 */
export const IpcChannel = {
  AppGetInfo: 'app:get-info',
  AppFlushDone: 'app:flush-done',
  ShellOpenExternal: 'shell:open-external',
  ProjectLoad: 'project:load',
  ProjectSave: 'project:save',
  ProjectImport: 'project:import',
  ProjectCreateEmpty: 'project:create-empty',
  ProjectRevealDataFolder: 'project:reveal-data-folder',
  ThemesList: 'themes:list',
  ThemesSave: 'themes:save',
  ThemesDelete: 'themes:delete',
  ThemesOpenFolder: 'themes:open-folder',
  PreviewRender: 'preview:render',
  ExportRun: 'export:run',
  ExportReveal: 'export:reveal',
} as const;

export type IpcChannel = (typeof IpcChannel)[keyof typeof IpcChannel];

/** Events pushed from main to renderer (no response). */
export const IpcEvent = {
  /** The window is about to close: save pending changes, then invoke AppFlushDone. */
  FlushRequest: 'app:flush-request',
} as const;
