# ADR 0012 — DOCX export: native document, embedded font, PNG ratings, sidebar as merged table

- **Status:** accepted
- **Date:** 2026-12-18
- **Phase:** 4

## Context

The brief asks for a DOCX that looks equivalent to the PDF of the same theme, generated natively (not
converted from HTML), with ratings as pictures with alternative text, the theme font embedded when possible
(otherwise a declared fallback), and the same document properties and post-export verification as the PDF.
Word has no stylesheet: whatever the theme says in CSS has to be said again for Word.

## Decision

- **Renderer** `src/core/export/docx.ts` (library `docx` 9.18) consumes the same `ResolvedCv` and mirrors
  `renderHtml` section by section: same display modes, hidden roles, short titles and reading order (sidebar
  first in `sidebar-left`). Packed with `Packer.pack(doc, 'uint8array')`, so it stays in `src/core`.
- **Theme configuration for DOCX** is an optional `docx` block in `manifest.json` (not a separate
  `docx.json`): text sizes relative to `tokens.fontSize`, headline and entry-title look, alignment, spacing,
  banner/sidebar padding, roles with plain titles, bold inline names. Every key has a default, so user themes
  without the block still export; colors, font, margins and sidebar width come from the tokens, so the theme
  editor drives the DOCX too.
- **Ratings** are PNG pictures rasterized in pure TypeScript (`src/core/render/rating-raster.ts`, same
  geometry as the SVG, 4×4 supersampling at 4 px per CSS px ≈ 384 dpi). The zlib compressor is injected
  (`zlib.deflateSync` from main and tests) so `src/core` keeps no Node built-ins. Alt text is localized
  ("4,5 de 5 estrellas"); identical ratings share one image. Text rating style stays text.
- **Font**: the theme's four TTF faces are embedded (`w:embedTrueTypeFonts`, obfuscated `.odttf`) and the
  metric-compatible system font is declared as `w:altName` (Arimo → Arial, Carlito → Calibri). Cost: about
  1.1 MB per file (four Arimo faces); accepted, portals typically allow 2–5 MB.
- **Line spacing**: Word's "multiple" spacing multiplies the font's natural line height, CSS multiplies the
  font size. `BundledFont.lineRatio` (now `FontFamily.lineRatio`) (hhea/typo metrics read from the files) converts one into the other.
- **Metadata**: `docProps/core.xml` and `docProps/app.xml` are rewritten completely after packing (title,
  subject, creator, keywords as one comma-separated string, description, lastModifiedBy, category, language,
  W3CDTF dates; `Application` = CV Builder) — nothing else (user name, machine) travels in them. Category is
  a new field of the metadata proposal, localized. Custom properties go to `custom.xml`.
- **Verification**: the written file is re-read (`readDocxMetadata`) and compared field by field, plus the
  embedded font and "every picture has alt text". The export screen shows the read-back.
- **Layouts**: `banner-header` is a shaded one-cell table. Sidebar layouts are one unsplittable table row
  per main-column block (a section title travels with its first entry; one row per further entry), the
  sidebar is one cell merged vertically over all rows, and a last splittable filler row takes any sidebar
  content left over.

## Spikes (Word 365 via COM on Windows, fonts not installed on the system)

| Question                                                | Result                                                                                |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Does Word use the embedded Arimo (regular/bold/italic)? | Yes: PDF exported by Word shows `___WRD_EMBED_SUB_*` fonts; accented text extracts OK |
| Does Word open our files without repair?                | Yes, all three themes, fixture and real seed (Letter/A4)                              |
| `keepNext` inside a table cell when the row breaks?     | Ignored: headings orphaned at the bottom of page 1 (theme B, first attempt)           |
| Merged sidebar + unsplittable rows                      | Headings stay with entries; sidebar continues on page 2                               |
| … with a sidebar longer than the main column            | Without filler row: half of page 1 left blank. With a splittable filler row: fills OK |
| Line height `auto` 1.15 vs CSS 1.15 (Arimo)             | Word lines ≈15.6 % taller → `lineRatio` 1.15 (hhea); after the fix page breaks match  |

Validation against `reference/` (real seed, Letter, English; outputs deleted afterwards): A, B and C are two
pages like the references, with the same structure, colors and rating pictures.

## Alternatives considered

- **HTML → DOCX conversion** (altChunk or a converter): rejected by the brief; Word renders altChunk HTML
  inconsistently and parsers often skip it.
- **One table row with both columns** (what the reference DOCX does): simplest, but Word splits rows at any
  line, so headings and company lines end up orphaned at the bottom of a page.
- **Section columns** (`w:cols`) for the sidebar: main content would flow into the narrow first column on
  page 2.
- **SVG pictures with PNG fallback**: crisper in Word 365 but more moving parts; 384 dpi PNG prints sharply.
- **A separate `docx.json` per theme** (what the plan sketched): one more file to validate and copy; the
  manifest already holds the tokens it depends on.

## Consequences

- Known degradations (documented for users): the sidebar background ends where the content ends on the
  last page; an entry never splits across pages in sidebar themes, which can leave a gap of a few lines at
  the bottom of a page; a sidebar heading can still end up at the bottom of the sidebar (inside the merged
  cell Word ignores "keep with next").
- DOCX page count is not known without a layout engine; the export screen shows none for DOCX.
- Word is the reference reader on this machine; LibreOffice and Google Docs were not checked.
- Verification is local only (Word COM); the automated tests check OOXML well-formedness, text, metadata,
  pictures and structure.
