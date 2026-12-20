# ADR 0020 — Export screen in tabs, with numbered steps and a pre-flight check for batches

- **Status:** accepted
- **Date:** 2026-12-19
- **Backlog:** item 3 (work package 5)

## Context

Export stacked everything on one page: what to export, the file metadata, the export button, then the batch
export and the file inspector far below. The owner found single and batch export "far from the user's view",
and the relation between a batch and each variant's metadata was invisible.

## Decision

- **Three tabs**: _Single file_, _Batch_, _Inspect a file_. The active tab lives in the navigation store, so
  it is remembered while the app runs and the tour can open _Single file_ for its export steps.
- **Single file** in numbered steps: ① variant, language, theme, page size; ② format and file name;
  ③ file metadata — folded when there is nothing to review (badge _Ready_), open by itself when a field
  needs attention (badge with the count), toggled by the user otherwise. Once focus is inside the step its
  state is frozen, so fixing the last warning does not fold away the field being typed in (found in review). The export button is sticky at the
  bottom of the form. The right column (preview, parser view, ATS review) is unchanged.
- **Batch**: the selection and the run (progress, results) moved into a hook kept by the Export screen, so a
  batch survives switching tabs (found in review); the right column lists every file the batch will write,
  with the final names main uses (cleaned, duplicates numbered). A **pre-flight** table shows one row per chosen variant and language with its
  theme, page size, untranslated texts and metadata warnings (metadata belongs to each variant, ADR 0013);
  _Review properties_ opens that variant and language at step 3 of _Single file_.
- **Layout fix found on the way**: work screens computed their height as "100% minus the title", ignoring the
  notice banner, so the whole page scrolled and the bottom of each screen (now the export button) went out
  of view. The main area is a flex column and Editor, Variants, Themes and Export take exactly the space left.

## Alternatives considered

- **A wizard with Next/Back** for single export: slower for the frequent case (change one thing, export).
- **Metadata always open**: the longest part of the form would push the button away again.
- **Pre-flight in a dialog before the batch runs**: one more click every time; a table in view is enough.

## Consequences

- E2E: `export-mode-*` tabs; tests that edit metadata unfold it first (`openMetadata`).
- The tour forces the _Single file_ tab for its two export steps.
