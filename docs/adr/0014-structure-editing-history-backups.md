# ADR 0014 — Editing the structure from the UI, undo/redo, backups and the project zip

- **Status:** accepted
- **Date:** 2026-12-19
- **Phase:** 6

## Context

Sections and fields are data (ADR 0006); Phase 6 lets the user create, rename, reorder, duplicate, hide,
delete and change the type of sections and fields from the UI "without losing data, with a preview of what
would be affected and undo" (brief §5), adds undo/redo and drag and drop (§9), automatic backups and a
whole-project zip (§4).

## Decision

- **Structure operations** live in `src/core/model/structure.ts` (pure, unit-tested). Every operation that
  touches data has a `plan…` twin that returns its impact without applying anything; the editor shows that
  impact and applies only on confirmation.
- **Section type changes keep everything**: fields and values stay; the fields the new type needs are added
  (a rating for "rated", a link for "links"); the preview lists the fields the new type does not print.
- **Field type changes convert values** through a neutral form (texts per language). A value that cannot be
  converted exactly (text that is not a date, a value only in a second language, other languages when a field
  stops being translatable…) is reported, and the field's original values are kept in a **hidden field**
  `<id>-original` ("… (original)"). Nothing is lost even if the user never undoes the change. Text → choice
  builds the options from the values in use, so it is exact. Deleting a field or section deletes (after a
  confirmation that says how much) — that is the user's explicit wish — and can be undone.
- **Undo/redo**: the renderer keeps previous documents (immutable snapshots; up to 100). Edits less than 1 s
  apart merge into one step (typing a word is one step); structure changes and deletions are always their
  own step. Ctrl/Cmd+Z, Ctrl+Y and Ctrl/Cmd+Shift+Z are caught by the renderer (also inside text fields) and
  marked handled, so neither the field's native undo nor the menu accelerator runs as well; the Edit menu's
  Undo/Redo send the same command for mouse users. The history resets when another project is opened.
- **Drag and drop** with `@dnd-kit` (already a dependency): sections in the tree, fields, and items (dragging
  an item makes the section's order manual, starting from the order shown). Keyboard works too (Space,
  arrows, Space); the ↑/↓ buttons stay.
- **Backups** (`<userData>/data/backups/`): a daily automatic copy (checked on load and at most hourly while
  saving; the newest 20 automatic copies are kept), copies before imports, restores, migrations and "start
  empty" (never pruned), and manual ones. The Settings screen lists them and restores one **by name** — main
  rejects anything that is not a backup it wrote; the current project is backed up before restoring.
- **Project zip**: `cv-builder-project.json` (marker), `cv.json` and the user themes (manifest + stylesheet).
  Import treats the zip as untrusted: allow-list of entry names (no `..`, no other files), at most 500
  entries, bytes counted while unpacking (5 MB for `cv.json`, 1 MB per theme file, 60 MB in total — a zip's
  declared sizes are not trusted), manifests validated, an existing user theme is never overwritten (it is
  reported as skipped), and the project is replaced only after it validates (with a backup). E2E tests pick
  the file with `CV_BUILDER_E2E_OPEN_FILE` instead of the open dialog.

## Alternatives considered

- **Refusing lossy type changes**: safe but blocks legitimate changes (a text "2019" → date).
- **Keeping lost values only in the undo history**: lost after a restart; a hidden field is visible in the
  structure editor and can be turned back on or converted again.
- **Command/patch based undo** (inverse operations): smaller memory, but every operation needs an inverse;
  documents are small (tens of KB) and immutable already, so snapshots are simpler and cannot drift.
- **Native text-field undo inside inputs**: unreliable with controlled React inputs and blind to structure
  changes; the app's history is the single source of truth.
- **Backups on every save**: hundreds of files a day; daily copies plus copies before risky actions cover
  the cases that matter.

## Consequences

- A conversion that is not exact leaves a hidden "(original)" field the user may want to delete later.
- 100 snapshots × a ~50 KB document stays well below 10 MB of memory.
- One E2E assertion (`toBeVisible`) failed once against the packaged app and did not reproduce in more than
  200 further runs (local and packaged); `package-e2e.sh` now passes Playwright arguments through
  (`--repeat-each`) to chase it if it comes back.
