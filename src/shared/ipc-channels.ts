/**
 * IPC channel names. Kept free of runtime dependencies so the sandboxed preload
 * can import it without bundling Zod. Schemas live in ./ipc-contract.ts (main only).
 */
export const IpcChannel = {
  AppGetInfo: 'app:get-info',
  AppGetLegal: 'app:get-legal',
  /** What changed since another version opened this data (ADR 0038); answered once per start. */
  AppTakeVersionChange: 'app:take-version-change',
  PreferencesGet: 'preferences:get',
  PreferencesSet: 'preferences:set',
  AppFlushDone: 'app:flush-done',
  ShellOpenExternal: 'shell:open-external',
  /** Puts text on the clipboard; the app never reads it (ADR 0040). Main window only. */
  ClipboardWriteText: 'clipboard:write-text',
  ProjectLoad: 'project:load',
  ProjectSave: 'project:save',
  ProjectImport: 'project:import',
  StarterKitSave: 'starter-kit:save',
  ProjectCreateEmpty: 'project:create-empty',
  ProjectRevealDataFolder: 'project:reveal-data-folder',
  ProjectExportZip: 'project:export-zip',
  ProjectImportZip: 'project:import-zip',
  BackupsList: 'backups:list',
  BackupsCreate: 'backups:create',
  BackupsRestore: 'backups:restore',
  ThemesList: 'themes:list',
  ThemesSave: 'themes:save',
  ThemesDelete: 'themes:delete',
  ThemesOpenFolder: 'themes:open-folder',
  ThemesImport: 'themes:import',
  ThemesExport: 'themes:export',
  FontsAdd: 'fonts:add',
  FontsDelete: 'fonts:delete',
  IconsAdd: 'icons:add',
  IconsUpdate: 'icons:update',
  IconsDelete: 'icons:delete',
  PreviewRender: 'preview:render',
  /** Opens (or brings to the front) the preview window (ADR 0025). Main window only. */
  PreviewWindowOpen: 'preview-window:open',
  /** What the preview window must show, sent by the main window whenever it changes. Main window only. */
  PreviewWindowPublish: 'preview-window:publish',
  /** The last published content, asked by the preview window when it loads. Preview window only. */
  PreviewWindowCurrent: 'preview-window:current',
  /** Opens the user manual window, in the interface language (ADR 0027). Main window only. */
  ManualOpen: 'manual:open',
  /** Which language and chapter the manual window shows, asked when it loads. Manual window only. */
  ManualCurrent: 'manual:current',
  ExportRun: 'export:run',
  ExportReveal: 'export:reveal',
  ExportBatch: 'export:batch',
  ExportBatchCancel: 'export:batch-cancel',
} as const;

export type IpcChannel = (typeof IpcChannel)[keyof typeof IpcChannel];

/** Events pushed from main to renderer (no response). */
export const IpcEvent = {
  /** The window is about to close: save pending changes, then invoke AppFlushDone. */
  FlushRequest: 'app:flush-request',
  /** Progress of a batch export: one event per finished file. */
  ExportProgress: 'export:progress',
  /** Edit → Undo / Redo from the native menu (Ctrl/Cmd+Z, Ctrl+Y / Shift+Cmd+Z): payload 'undo' | 'redo'. */
  HistoryCommand: 'app:history',
  /** File → Home, Help → Tutorial, View → Preview in window from the native menu (an AppCommand). */
  AppCommand: 'app:command',
  /** To the main window: the preview window opened or closed (payload `{ open: boolean }`). */
  PreviewWindowState: 'preview-window:state',
  /** To the preview window: new content to show (a PreviewWindowContent). */
  PreviewWindowContent: 'preview-window:content',
  /** To the manual window: show this language and chapter (`{ language, chapter }`). */
  ManualShow: 'manual:show',
} as const;
