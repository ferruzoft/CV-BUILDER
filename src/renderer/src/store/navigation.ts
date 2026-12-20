import { create } from 'zustand';

/** The app's screens, in navigation order. Home comes first (backlog item 9, ADR 0019). */
export const SCREEN_IDS = ['home', 'editor', 'variants', 'themes', 'export', 'settings'] as const;
export type ScreenId = (typeof SCREEN_IDS)[number];

interface NavigationState {
  screen: ScreenId;
  go: (screen: ScreenId) => void;
}

/** Which screen is shown; a store because the native menu and the tour navigate too. */
export const useNavigation = create<NavigationState>()((set) => ({
  screen: 'editor',
  go: (screen) => {
    set({ screen });
  },
}));
