# ADR 0019 — Home screen, first-run setup, guided tour and a localized native menu

- **Status:** accepted
- **Date:** 2026-12-19
- **Backlog:** items 9 and 10 (work package 4); decision D8

## Context

Once a CV was open there was no way back to the start: the welcome screen only appeared without a project.
New users got no orientation, and the native menu was in English whatever the interface language.

## Decision

- **Home** is the first entry of the navigation and **File → Home** (Ctrl/Cmd+Shift+H). It shows the open CV
  (name, sections, entries) with _Continue_, _Start from another CV_ (import or start empty, behind an inline
  confirmation; the current CV is backed up first, as before), the interface preferences and the tutorial. The
  active screen moved into a small store (`useNavigation`), because the menu and the tour navigate too.
- **First run** (`tutorialDone` false in `preferences.json`, ADR 0018): the welcome screen shows step 1 — language
  and appearance — before step 2, how to begin.
- **Tour offer**: the first time a CV is open, a card offers the tour: _Start_, _Not now_ (asked again next
  session) or _Don't show again_. Finishing, skipping or closing the tour also counts as done.
- **Tour**: 11 steps — a centered welcome (with the language and appearance controls, so a repeated tour can
  switch language too), nine highlights of existing screen regions (found by CSS selector after navigating to
  their screen) and a closing step on Home. A dimmed backdrop with a cut-out, a bubble placed beside the
  element where it fits (centered if the element never appears, re-placed on resize). The keyboard rules are
  handled on the document — Escape ends it, Tab stays in the bubble and returns to it — so a click on the
  backdrop or the text does not break them (found in review); focus goes back to the button that opened it.
  Own component: no new dependency.
- **Repeat** from Home, Settings → _Interface_ and **Help → Tutorial** (D8).
- **Native menu in the interface language**: labels for es/pt/en in `src/main/menu.ts`, rebuilt whenever the
  language changes. Native open/save dialogs carry no texts of ours (the system translates them).
- **E2E**: `CV_BUILDER_E2E_OPEN_FILE` now also answers the JSON import dialog (`:cancel` acts as a cancelled
  dialog), so Home's import is tested both ways. `CV_BUILDER_E2E_SKIP_INTRO=1` makes main report the intro as seen (without writing it); the launch
  helper sets it unless a test asks for `intro: true`.

## Alternatives considered

- **A tour library** (react-joyride and the like): another dependency with React-version coupling, for what a
  ~200-line component does with the app's own styles and translations.
- **Home only inside Settings**: navigation hidden among settings; the owner's own concern was finding it.
- **Brand as the Home link** as well: two controls for one destination; the nav entry and the menu suffice.

## Consequences

- New screens or moved regions can break a tour step: each step's selector is checked by the E2E tour test
  (every step must highlight something and keep its bubble on screen).
- The View → Appearance menu item suggested in item 2 was not added: Settings and Home cover it.
