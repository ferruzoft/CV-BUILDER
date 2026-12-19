# ADR 0007 — Persistence, autosave and editor state

- **Status:** accepted
- **Date:** 2026-12-18
- **Phase:** 1

## Context

Data must live in `app.getPath('userData')` as readable, git/backup-friendly JSON, with atomic writes, schema
versions, migrations and automatic backups. The editor autosaves.

## Decision

### Files

```
<userData>/data/cv.json             current document (schemaVersion 2), pretty JSON, LF, trailing newline
<userData>/data/backups/*.json      cv-schema-v1-<ts>.json, cv-before-import-<ts>.json, cv-before-new-<ts>.json
```

- **Atomic write**: temp file in the same folder → `fsync` → `rename`; renames retried with backoff on
  `EPERM/EBUSY/EACCES` (Windows antivirus/indexers). No temp files are left behind.
- Timestamps in file names avoid `:` (invalid on Windows). A UTF-8 BOM is accepted when reading.
- A **corrupt or newer** `cv.json` is never overwritten on load. "Start empty" **moves** it to `backups/`.
- Migration on load keeps a copy of the original before saving the migrated file.
- Imports are limited to 5 MB and always back up the current project first.

### Seed discovery (first launch)

The renderer never sends file paths. Main offered, in order: an environment variable, the seed file in
`<userData>`, and in development the one in the project root; otherwise a native open dialog. A second variable
disabled the last two, and **the E2E helper always set it**, so tests could never pick up the developer's real
seed (found during Phase 1 when a test without a seed was offered the real file name). **Superseded by ADR
0016**: only `CV_BUILDER_E2E_IMPORT` (tests and automation) offers a file; users import with the dialog.

### Autosave and closing

- Zustand store; every edit is a **pure operation** `(doc) => doc` from `src/core/model/operations.ts`
  (an operation that changes nothing returns the same object, so no save is scheduled).
- Debounced autosave (600 ms); if the document changes while saving, it saves again. Indicator:
  saved / unsaved / saving / error.
- **Flush on close**: the window's `close` is intercepted; main asks the renderer to save, then closes
  (3 s timeout if the renderer is unresponsive). Covered by an E2E test that closes immediately after typing.

### Forms

The editor is generated from field definitions at runtime, binds inputs directly to the store and validates
with the same runtime Zod schemas as the core (`validateContent`). **react-hook-form was removed**: with fully
dynamic fields and per-keystroke autosave it would duplicate state (form state vs. document) and need resets on
every locale/item switch. It can be re-added for fixed forms if a later phase benefits from it.

Inputs keep a local draft only while the typed text is not yet a valid value (dates, comma-separated tags,
incomplete date ranges), using React's "adjust state when a prop changes" pattern instead of effects.

## Consequences

- Undo/redo (Phase 6) can store document snapshots, since operations are pure and immutable.
- `npm run verify` covers the store logic through E2E (autosave, restart persistence, flush on close).
