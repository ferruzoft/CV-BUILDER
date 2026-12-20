import { create } from 'zustand';

/** The app's screens, in navigation order. Home comes first (backlog item 9, ADR 0019). */
export const SCREEN_IDS = ['home', 'editor', 'variants', 'themes', 'export', 'settings'] as const;
export type ScreenId = (typeof SCREEN_IDS)[number];

/** The three ways of the Export screen (backlog item 3, ADR 0020). */
export const EXPORT_MODES = ['single', 'batch', 'inspect'] as const;
export type ExportMode = (typeof EXPORT_MODES)[number];

interface NavigationState {
  screen: ScreenId;
  go: (screen: ScreenId) => void;
  /** Remembered while the app runs, so coming back to Export shows the same tab. */
  exportMode: ExportMode;
  setExportMode: (mode: ExportMode) => void;
}

/** Which screen (and Export tab) is shown; a store because the native menu and the tour navigate too. */
export const useNavigation = create<NavigationState>()((set) => ({
  screen: 'editor',
  go: (screen) => {
    set({ screen });
  },
  exportMode: 'single',
  setExportMode: (exportMode) => {
    set({ exportMode });
  },
}));
