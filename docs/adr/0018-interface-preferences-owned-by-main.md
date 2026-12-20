# ADR 0018 — Interface language and appearance, owned by the main process

- **Status:** accepted
- **Date:** 2026-12-19
- **Backlog:** items 1 and 2 (work package 3); decision D1

## Context

The interface language was chosen only in Settings and stored in the renderer's `localStorage`. The app already
had a dark palette, but it only followed the operating system. The owner wants both choices on the welcome
screen too, and the tutorial (backlog item 10) will need main to know the language for the native menu.

## Decision

- **Appearance**: _System_ (default), _Light_, _Dark_ (D1). Main sets `nativeTheme.themeSource`; Chromium then
  updates `prefers-color-scheme`, so the existing CSS needs no class switching, and native parts of the window
  follow.
- **Preferences live in `<userData>/preferences.json`, owned by main** (`PreferencesStore`): read before the
  first window opens, so a dark start has a dark window background and no light flash; written atomically;
  read leniently (a missing, corrupt or partly invalid file falls back field by field to the defaults).
  Updates run one after another and the new state counts only once it is on disk (the review reproduced a
  stale file with concurrent writes); the window's own background follows every change, including the system
  switching while on _System_.
- **Startup never depends on the file**: if preferences cannot be read or written, the interface still renders
  (system language), and an unsaved appearance makes the control show the one actually in use.
- `language: null` means "never chosen": the interface follows the system language until the user picks one.
  A language stored in `localStorage` by earlier versions is moved to the file once and removed.
- Two IPC calls: `getPreferences`, `setPreferences` (a strict partial: unknown keys, unknown values and an empty
  change are refused).
- One component, `InterfacePreferences`, in Settings → _Interface_ and at the foot of the welcome card (after
  the heading and the actions, so reading and Tab order reach the main choices first).
- The CV itself (preview, PDF, Word) never follows the app's appearance: pages keep their theme's colors.

## Alternatives considered

- **Keep `localStorage`**: main cannot read it before the window exists (light flash) nor localize the menu.
- **A CSS class toggled by the renderer**: duplicates the palette selectors and leaves native parts light.
- **High contrast as a fourth option**: needs its own palette and contrast audit; left for later (D1).

## Consequences

- E2E: Playwright emulates `prefers-color-scheme: light` when it launches Electron; tests of the appearance
  launch with `realColorScheme: true` (helper option for `colorScheme: null`).
- Every screen was checked in dark mode with the fixture; no fixed color looked wrong.
