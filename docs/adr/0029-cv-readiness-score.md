# ADR 0029 — CV readiness: one figure, plain criteria, no promise

- **Status:** accepted
- **Date:** 2026-12-21
- **Backlog:** item 21 (work package 16); decision D25

## Context

The owner asked for a percentage of "ATS criteria met", shown when a CV is imported or started from zero, so that
reaching 100 % feels like a game with clear rules. Until now the ATS review (Export → ATS review) listed its checks
for the PDF just rendered: no overall figure, far from the editor, and blind to missing content such as an empty
summary or jobs without dates.

D25 settled the name and the honesty: **CV readiness**, not "ATS %" — no tool can know how a particular company's
system reads a CV.

## Decision

- **Pure core** (`src/core/readiness/score.ts`): `computeReadiness({ doc, variant, cv, theme, pageCount? })` for the
  active variant in one language. Seventeen criteria with fixed weights that add up to 100:
  - content (65): name 5, email 5, phone 5, headline 5, summary 10, a job with a title and a start date 10, the
    latest job described (bullets or text) 5, education 5, skills 5, translations 10;
  - format (35), from the ATS review's own rules: standard headings 5, consistent dates 5, links with a protocol 5,
    readable text (theme contrast) 5, one column 4, levels as text 3, at most two pages 8.
- **Statuses**: `done` and `todo` count; `notApplicable` (a section the variant hides on purpose, translations in
  the main language, no links, nothing rated, no job yet for "latest job described") and `pending` (the length
  before any preview was printed) are left out, and the figure is the share of the points that count. Experience
  is never "not applicable": hidden by the variant it stays to do. The figure never shows 100 % while something is
  left. Each `todo` carries its gain (its share in percentage points) and a **fix**: a profile field, a section or
  item (with the field to focus), "add the standard section", the translations panel, or the Variants or Themes
  screen.
- **Left to the ATS review**: reading order and embedded fonts need the exported file's text and structure; the
  checklist says so. The other ATS rules are computed without a PDF.
- **Length without a new print**: every docked preview publishes its page count per variant × language × theme ×
  page size (`readiness/page-counts.ts`, not counting the theme editor's unsaved drafts). Home, which shows no
  preview, prints the CV once when nothing is known. The figure uses the saved theme.
- **Interface**: a ring with "CV readiness 72 %" in the editor's toolbar and on Home (Home also spells out the next
  step). It opens a native modal `<dialog>` (Escape, focus kept inside, top layer): next steps (three, biggest
  first, with "+n %" and a button), the rest to do, what is done (compact chips), what does not count, the honest
  note and a link to the manual. A "Ready to send" badge at 100 %.
- **Milestones** at 50, 80 and 100 %: a short `role="status"` note — not a dialog — the first time each is
  reached, never while the length is still unknown (the figure could be too high). The highest one celebrated is
  kept in `preferences.json` (`readinessMilestone`, main-owned like the other preferences, ADR 0018); it only goes
  up, so a milestone is shown once per computer, not once per CV.
- **"Add the section"** uses a new core operation, `addStandardSection`, which inserts the preset (with its role,
  so themes and the score recognise it) where the standard order puts it; undoable like any edit.
- The manual's chapter 2 lists the criteria and weights in three languages, with a picture of the checklist. The
  picture script now draws its marks in the top layer, so they show above an open dialog.

## Found in review

- A page count kept only by variant, language, theme and page size let the figure use the old length right after
  an edit: typing the last missing text could celebrate 100 % a moment before the preview reported a new page.
  Each count now remembers the document it was printed from; the figure still uses the last one, but milestones
  wait for a count of the current document (`milestoneToCelebrate`, unit-tested), and Home prints again when its
  count is stale.
- "Hidden" only looked at the variant: a section unticked in the editor's section list, or one whose every item is
  hidden, showed as "empty" with a fix that changed nothing. Both are hidden on purpose now; experience hidden in
  the section list sends the user back to that list.
- A job with dates but no title was called "undated"; it is "untitled" now, with the cursor in the title field.
- The fix buttons are described by their row's text (otherwise a screen reader hears "Open it" many times), and
  the milestone note appears inside a live region that is always in the page, so it is announced.
- E2E now also covers "Add the section" (and undoing it) and the translations fix.

## Alternatives considered

- **Call it an ATS score** or a "pass rate": rejected (D25) — it would promise what no tool can know.
- **Score the exported PDF only** (reading order, fonts): needs a full export on every edit; those checks stay in
  Export → ATS review, which already does them on the real file.
- **Weights the user can change**: more knobs than the request needs, and a figure that means something different
  on every computer.
- **Celebrate milestones per CV**: the project has no identity that survives an import; per computer is simpler and
  never repeats.
- **A popover instead of a modal dialog** for the checklist: it is long and holds buttons that navigate away; a
  modal dialog gives the expected keyboard behaviour for free.

## Consequences

- One more preference key (`readinessMilestone`, 0/50/80/100), validated in the IPC contract and read leniently.
- A sidebar theme or graphic levels cost a few points (4 and 3) while the ATS review only notes them; the checklist
  says most systems read them and why one column is the safest choice.
- The length can be stale on Home after edits made elsewhere without a preview; any preview corrects it.
