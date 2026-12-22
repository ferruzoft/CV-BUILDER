# ADR 0031 — The layout adapts to the window

- **Status:** accepted
- **Date:** 2026-12-22
- **Backlog:** item 28 (version 0.1.1, branch `v0.1.1-responsive`); decision D32 (accepted by the user 2026-12-22)

## Context

The owner saw a _Delete_ button fall out of the layout, under another element. The app's window can be as small as
1024×640 (`minWidth`/`minHeight` of the main window).

## Spike (2026-12-22)

A scan walked every screen (Home; the editor's profile, a section with an item and its structure open, the
translations; the four tabs of Variants; Themes; the three ways of Export; Settings) and reported pages wider than the
window, panels that scroll sideways, and controls whose visible parts overlap.

| Finding at 1024×640                                                                                                                                        | Cause                                                                                                                                                                                 |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Editor: the form was 245–260 px wide with 494 px of content; it scrolled sideways and the structure's _Delete_ / ✕ buttons sat on the inputs next to them. | `minmax(150px, 220px) minmax(260px, 1fr) minmax(240px, 400px)`: CSS grid grows the side tracks to their maximum before the flexible one gets anything, so the form got what was left. |
| The field "Sort items" and "Role" (`.inline-field`) did not wrap their long option texts.                                                                  | `inline-flex` without line breaks.                                                                                                                                                    |
| Export → Batch: the _Before exporting_ table broke words letter by letter ("V a r i a n t e").                                                             | The same grid problem (the side column took 420 px) and `overflow-wrap: anywhere` in table cells.                                                                                     |
| English only: the preview's toolbar (zoom, magnifier, _Open in window_) needed 252 px in a 240 px panel.                                                   | `inline-flex` without line breaks.                                                                                                                                                    |
| The section list cut names inside words ("profesio / nal").                                                                                                | `overflow-wrap: anywhere` and a 150 px column.                                                                                                                                        |

Two traps of the measurement itself: unmaximising a window that is not maximised restores its earlier size (and undoes
a resize), and the hidden window that prints PDFs is also a window without `#` in its address.

## Decision

- **Side columns are a share of the width with limits; the middle column takes the rest**: editor
  `clamp(180px, 20%, 240px) minmax(0, 1fr) clamp(240px, 30%, 400px)`, and the same pattern in Variants, Themes and
  Export (`minmax(0, 1fr) clamp(300px, 38%, 420px)`). The navigation is `clamp(180px, 16vw, 220px)`.
- **The editor's side panel can be folded** (_Hide ⇥_ / _⇤ Preview_, one toggle button), remembered on this computer. Folded panels stay
  mounted, so the preview keeps reporting the length to the readiness score (ADR 0029); asking for the translations
  (from the readiness checklist) or starting the tour unfolds it.
- Rows wrap instead of overflowing: `.inline-field`, the preview's toolbar; words break only when a single word is wider
  than its column (`overflow-wrap: break-word` in the section list and the batch table); one option per line in the
  batch's variants, languages and formats.
- `[hidden]` always hides, also on elements whose class sets a display.
- **A permanent E2E check** (`tests/e2e/responsive.spec.ts`) walks every screen in English at 1500×800, 1280×720 and
  1024×640, and in Spanish and Portuguese at 1024×640, and fails on a page wider than the window, a panel scrolling
  sideways, or overlapping controls (visible parts only; folded `<details>` and pinned bars excluded). With the old
  grid it fails on the editor (checked).
- All the manual's pictures were captured again (the navigation is narrower at 1280 px). The videos are recorded again
  with items 26 and 27 of the same version.

## Found in review

- Folding or unfolding dropped keyboard focus to the page (one button was hidden, the other removed), and the fold
  button sat inside the tablist, which may hold only tabs. Now one toggle button, next to the tablist, changes its
  label and `aria-expanded` and keeps focus; its spoken name leaves out the arrow.
- The remembered fold, unfolding for the translations and for the tour had no tests: a unit test covers the store,
  an E2E covers focus and a restart.
- The scan now also reports controls cut off by a box that hides its overflow, and controls under a label, badge or
  heading; the Spanish/Portuguese pass checks that the window really is 1024×640. Known limit: a pinned bar is
  skipped as a whole (it holds one button today).

## Alternatives considered

- **Media queries on the window width**: they would need a breakpoint per screen and per state (panel folded or not);
  proportional tracks adapt continuously and keep one rule per grid.
- **Raising the minimum window size**: hides the problem on small laptops and at 125–150 % display scaling.
- **Folding the side panel automatically below a width**: surprising when the window is resized; folding stays the
  user's choice and the layout works either way.

## Consequences

- At 1280 px the navigation is ~205 px instead of 220 px; on the smallest window the form gets about 350 px instead of
  250 px, and about 600 px with the side panel folded.
- New screens must keep passing `responsive.spec.ts`: add their crowded states to its list.
