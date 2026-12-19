# ADR 0013 — Variants in the project, editable file metadata, batch export, ATS checks and offer matching

- **Status:** accepted
- **Date:** 2026-12-18
- **Phase:** 5

## Context

Phase 5 turns one CV into several application profiles (variants), lets the user see and edit the
properties written into every file before exporting, exports many files at once, and helps judge how an
ATS and a given job offer see the CV — all offline, without rewriting the user's content.

## Decision

- **Variants live in the document** (`cv.json`, schema v3). Migration 2 → 3 adds one variant, "General"
  (default language, theme C, A4). They travel with backups and the JSON export. Theme, page size and file
  name template belong to the variant; the machine only remembers the active variant and the last format.
  Settings saved by earlier versions in `localStorage` move once into the first variant if it is untouched.
- A variant stores **only differences** from the base data (hidden sections/items, order, limits, text
  overrides, metadata); operations in `src/core/variants/operations.ts` drop an override that equals the
  base. An item the variant shows explicitly wins over the section's "hide entries ended before" limit.
  A text override applies only in the languages it was written for (no fallback that would mix languages).
- **File metadata**: automatic proposal → document metadata → the variant's values for that language →
  placeholders expanded (`{nombre} {titular} {puesto_objetivo} {idioma} {fecha}`, English aliases too).
  The Export screen's panel edits the variant directly: an empty field means "use the proposal" (shown as
  the placeholder), "Reset" removes the value. These per-variant values are the "reusable metadata
  templates" of the brief: duplicating a variant copies them; there is no separate template library.
  Warnings for empty, too-long and duplicate fields; the panel shows the final values and, per format, what
  else is written (Creator/Producer, last modified by, dates, file name, page size, page estimate).
- **Custom properties** can be added, renamed and removed per variant (the first edit copies the
  document's list) and each one chooses its formats (PDF Info/XMP, DOCX custom.xml).
- **Privacy**: "remove unnecessary metadata" omits the generator name everywhere it was written (PDF
  Creator/Producer and XMP tool, DOCX Application, HTML `meta generator`, JSON Resume `meta.generator`). We
  never write paths, system user names or software versions in any case; the panel lists the personal data
  that does travel (author, custom properties).
- **Batch export** (`ExportBatch`): the renderer sends variants × languages × formats as jobs (≤ 200, Zod
  validated); main asks for a folder once (or uses `CV_BUILDER_E2E_EXPORT_DIR`), makes names unique within
  the batch (`CV (2).pdf`), writes and verifies each file, pushes one `ExportProgress` event per file and
  stops after the current file on `ExportBatchCancel`. One batch at a time (`busy`). Existing files with the
  same name in the chosen folder are overwritten, as the single export's save dialog would after its own
  confirmation — choosing an empty folder is the user's call.
- **ATS checks** (`src/core/ats/rules.ts`): reading order (from the parser text), columns, text in images,
  embedded fonts, standard headings (en/es/pt vocabulary), mixed date precision, contact, page count,
  links without protocol, hidden/low-contrast text, missing translations. They warn, never block; every
  rule reports, also when it passes. Mixed periods (`2015` vs `2017-01`) within a section are a warning;
  single dates with or without month only a note.
- **"What the parser sees"** extracts the preview PDF's text with pdf.js; the ATS panel reads page count and
  embedded fonts with pdf-lib. **"Inspect file"** reads any PDF/DOCX the user picks. All three run in the
  sandboxed renderer: untrusted files are never parsed by the privileged main process. (pdf-lib and jszip
  are therefore in the renderer bundle; `docx` is not.)
- **Offer matching** (`src/core/matching/offer.ts`): local tokenizer with en/es/pt stopwords and technical
  spellings (C#, CI/CD, Node.js), CV vocabulary first, then frequent words and repeated two-word phrases;
  each term is present in the variant, in the data but hidden in the variant (with the items to show), or
  missing. The only action offered is showing those items or switching to the variant with the best
  coverage. The offer text is not saved.

## Alternatives considered

- Variants in a separate file or in `localStorage`: lost with a project zip/backup and not portable.
- A metadata-template library independent of variants: one more concept for the same result.
- Parsing inspected files in main (as the exports are verified): more privileges for untrusted input.
- Keyword extraction with a library or model: a dependency or network for a few hundred lines of rules
  that the tests pin down; no data may leave the machine anyway.

## Consequences

- Schema v3; old projects migrate on load (a backup of the original is kept, as for v1 → v2).
- Batch export overwrites same-named files in the chosen folder (documented for users).
- Offer matching is lexical: synonyms ("QA" vs "quality assurance") are not matched; the UI says missing
  terms are for the user to judge and never adds them.
- The page estimate is the preview's page count (exact for PDF; DOCX follows the same layout but Word may
  differ by a few lines).
