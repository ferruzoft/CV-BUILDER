# PDF — why it is built this way

Full record: `docs/adr/0003-pdf-library.md` and `docs/adr/0008-pdf-pipeline.md`. Key evidence:

| Check (Electron 45, @cantoo/pdf-lib 2.11, pdf.js 6.5) | Raw Chromium | Full rewrite | Incremental |
| ----------------------------------------------------- | ------------ | ------------ | ----------- |
| StructTreeRoot, MarkInfo /Marked, /Lang, outline      | ✔            | ✔            | ✔           |
| Structure tree and text order (pdf.js)                | —            | identical    | identical   |
| "Skia/PDF mNNN" / "Chromium" still in the file        | yes          | **no**       | **yes**     |

- `@page { size; margin }` drives page size (A4 595×842 pt, Letter 612×792 pt) with `preferCSSPageSize`.
- Fonts come from `app://cv-builder/fonts/…` (bundled TTFs); Chromium embeds subsets.
- Info written: Title (shown in title bar), Author, Subject, Keywords, Creator/Producer from `meta.generator`
  ("CV Builder", no version; left out when the variant omits it, ADR 0013), dates, catalog `/Lang`, custom
  properties as extra Info keys; XMP mirrors them, custom ones as `cvb:properties` name/value pairs (keys may
  contain spaces or accents).
- The preview uses the same printed PDF (raw) rendered with pdf.js in the renderer, so page breaks match.
- Page-break rules: keep an entry's heading lines with the next line, never split a bullet; entries may
  continue across pages between bullets (matches the references).
