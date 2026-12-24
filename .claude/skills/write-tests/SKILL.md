---
name: write-tests
description: Write or fix CV Builder tests — Vitest unit tests for src/core and pure main-process modules, and Playwright `_electron` E2E tests that drive the real app. Use this whenever you add or change behavior, touch anything under tests/, a test fails, or the user asks for "pruebas", "tests", "E2E", "cobertura" or QA checks.
when_to_use: New behavior needs a test; a test is red or flaky; coverage dropped; a bug needs a regression test.
---

# Writing tests here

Prefer tests that are hard to fool: E2E that drives the real UI and inspects the produced file, reading-order
checks on extracted PDF text, round-trips through persistence. Unit tests are for pure logic in `src/core`
and Node-only modules in `src/main` (storage, theme registry/store).

## Data

- Only fictitious data: `fixtures/cv-fixture.json` (seed format v1, covers half stars, `yyyy` and `yyyy-mm`
  dates, a current job, certifications with and without `shortTitle`, accents, an end-date tie) and
  `fixtures/json-resume-fixture.json`. URLs on `example.com`/`example.org`, phones `555-01xx`.
  `tests/unit/fixture.test.ts` enforces that; extend the fixture rather than inventing data inline.
- Never read the private seed, `reference/` or the app's data folder from a test.

## Unit (Vitest — `tests/unit/**/*.test.ts`, and next to the code for `src/renderer`)

- Helpers in `tests/unit/core/helpers.ts`: `fixtureDocument()` (migrated fixture, fresh copy),
  `rawFixture()`, `section(doc, id)`, `loadTheme(id)`, `builtinThemeIds()`.
- Pure main modules use temp folders (`mkdtempSync(join(tmpdir(), …))`, removed in `afterEach`).
- Coverage thresholds live in `vitest.config.mts` (core + shared); `npm test` fails below them.
- Built-in themes are covered generically (`it.each(builtinThemeIds())`): manifest valid, no positioned
  boxes, no contrast issues. A new theme gets those checks for free.

## E2E (Playwright `_electron` — `tests/e2e/*.spec.ts`)

- Launch only through `tests/e2e/helpers/launch.ts`: `launchApp()`, `launchWithFixtureProject()`
  (imports the fixture via the welcome screen), `waitForSaved()`, `readProject()`. Options: `userDataDir`
  (restart persistence), `seed` (`null` = none), `exportDir` (exports without the save dialog).
- `mainPage(app)` waits for the main window (the first one is the loading screen); `confirmDialog(window)` and
  `cancelDialog(window)` answer the app's confirmation; what an action reports is in `action-notice`.
- Specs that share an app instance use `test.describe.configure({ mode: 'serial' })`.
- Select elements by `data-testid`; field inputs have ids `f__<section>__<item>__<field>__-`
  (profile: `f__profile__-__<field>__-`; list entries append `__<index>`).
- PDFs: `readPdfMetadata()` from `src/core/export/pdf-metadata.ts`, and a `pdfText()` helper using
  pdf.js legacy build (see `tests/e2e/export.spec.ts`). Assert reading order with `indexOf` comparisons.
- Build before running (`npm run build && npx playwright test <spec>`): E2E runs the code in `out/`.
- Adding a method to `window.cvApi` → update the exact key list in `tests/e2e/app-shell.spec.ts`.

Library and TypeScript gotchas already hit in this repo: [references/gotchas.md](references/gotchas.md).
