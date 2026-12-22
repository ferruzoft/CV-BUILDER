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
  /** The editor's side panel; the readiness checklist opens the translations from elsewhere. */
  editorAside: EditorAside;
  /** Shows that tab of the side panel (unfolding it). */
  setEditorAside: (aside: EditorAside) => void;
  /** The side panel folded away to give the form the room (remembered on this computer; backlog item 28). */
  editorAsideFolded: boolean;
  setEditorAsideFolded: (folded: boolean) => void;
}

const FOLDED_KEY = 'cv-builder.editorAsideFolded';

function loadFolded(): boolean {
  try {
    return window.localStorage.getItem(FOLDED_KEY) === 'true';
  } catch {
    return false;
  }
}

function saveFolded(folded: boolean): void {
  try {
    window.localStorage.setItem(FOLDED_KEY, String(folded));
  } catch {
    // Not remembered; the panel still folds.
  }
}

export type EditorAside = 'preview' | 'translations';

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
  editorAside: 'preview',
  setEditorAside: (editorAside) => {
    saveFolded(false);
    set({ editorAside, editorAsideFolded: false });
  },
  editorAsideFolded: loadFolded(),
  setEditorAsideFolded: (editorAsideFolded) => {
    saveFolded(editorAsideFolded);
    set({ editorAsideFolded });
  },
}));
