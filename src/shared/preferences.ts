/**
 * App-wide preferences that main owns (ADR 0018): read before the window opens, so a dark start has no light
 * flash and main knows the interface language. Dependency-free: the renderer imports it too.
 */

/** Languages of the app INTERFACE. Not to be confused with CV content locales. */
export const UI_LANGUAGES = ['es', 'pt', 'en'] as const;
export type UiLanguage = (typeof UI_LANGUAGES)[number];

/** `system` follows the operating system's light/dark setting. */
export const APPEARANCES = ['system', 'light', 'dark'] as const;
export type Appearance = (typeof APPEARANCES)[number];

export interface Preferences {
  /** null = never chosen: the interface follows the system language. */
  language: UiLanguage | null;
  appearance: Appearance;
  /** The first-run setup and the tour were finished or dismissed for good (ADR 0019). */
  tutorialDone: boolean;
  /**
   * The highest CV readiness milestone already celebrated (0, 50, 80 or 100; ADR 0029): each one is shown once,
   * the first time it is reached. It only goes up.
   */
  readinessMilestone: ReadinessMilestoneValue;
}

/** 0 = none yet. Kept here (not imported from core) because the sandboxed preload imports this file. */
export const READINESS_MILESTONE_VALUES = [0, 50, 80, 100] as const;
export type ReadinessMilestoneValue = (typeof READINESS_MILESTONE_VALUES)[number];

export const DEFAULT_PREFERENCES: Preferences = {
  language: null,
  appearance: 'system',
  tutorialDone: false,
  readinessMilestone: 0,
};

/**
 * Commands the native menu sends to the main window (File → Home, Help → Tutorial, View → Preview in window,
 * Help → User manual).
 */
export const APP_COMMANDS = ['home', 'tutorial', 'previewWindow', 'manual'] as const;
export type AppCommand = (typeof APP_COMMANDS)[number];

export function isUiLanguage(value: unknown): value is UiLanguage {
  return typeof value === 'string' && (UI_LANGUAGES as readonly string[]).includes(value);
}

export function isReadinessMilestone(value: unknown): value is ReadinessMilestoneValue {
  return typeof value === 'number' && (READINESS_MILESTONE_VALUES as readonly number[]).includes(value);
}

export function isAppearance(value: unknown): value is Appearance {
  return typeof value === 'string' && (APPEARANCES as readonly string[]).includes(value);
}
