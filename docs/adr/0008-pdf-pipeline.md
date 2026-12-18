# ADR 0008 — PDF pipeline: printToPDF (tagged) + full-rewrite metadata + XMP

- **Status:** accepted (closes the risks left open in ADR 0003)
- **Date:** 2026-12-18
- **Phase:** 2

## Context

ADR 0003 required verifying, before building the export, that post-processing with pdf-lib does not break the
tagged structure produced by Chromium, and how to write XMP and custom properties.

## Experiment (Electron 45.8.2, @cantoo/pdf-lib 2.11.1, pdf.js 6.5)

A tagged PDF (`generateTaggedPDF: true`, `generateDocumentOutline: true`) was post-processed in two ways
(full `save()` and incremental `commit()`), then inspected with pdf-lib and pdf.js:

| Check                                          | Raw (Chromium)   | Full rewrite  | Incremental            |
| ---------------------------------------------- | ---------------- | ------------- | ---------------------- |
| `/StructTreeRoot`, `/MarkInfo /Marked true`    | ✔                | ✔             | ✔                      |
| `/Lang` (from `<html lang>`), outline          | ✔                | ✔             | ✔                      |
| Structure tree (pdf.js `getStructTree`)        | 926 B            | **identical** | identical              |
| Text content and order (pdf.js)                | —                | **identical** | identical              |
| Info / XMP / custom Info keys written          | —                | ✔             | ✔                      |
| `Skia/PDF m156` / `Chromium` left in the file  | yes              | **no**        | **yes** (old revision) |
| Page size with `preferCSSPageSize` + `@page`   | Letter 612×792 ✔ |               |                        |
| Inline `<script>` under `script-src 'none'`    | blocked ✔        |               |                        |
| `document.fonts.ready` via `executeJavaScript` | works ✔          |               |                        |

## Decision

1. **HTML → PDF with `webContents.printToPDF`** in a hidden, sandboxed window without preload, loading the
   document from `app://cv-builder/__render/<random>.html` (in-memory, single use) with
   `script-src 'none'`. Page size and margins come from CSS `@page` (`preferCSSPageSize: true`);
   `generateTaggedPDF` and `generateDocumentOutline` are on. Main waits for `document.fonts.ready`.
2. **Fonts**: Arimo (OFL 1.1) is bundled and served at `app://cv-builder/fonts/…`, so PDFs are identical on
   Windows/macOS/Linux; Chromium embeds subsets. The standalone HTML export embeds the fonts as data: URIs.
3. **Post-processing with a FULL rewrite** (`save({ useObjectStreams: false })`), not an incremental update:
   same structure and text, and Chromium's generator fingerprint is really removed (privacy requirement).
4. **Metadata written**: Title (shown in the window title bar), Author, Subject, Keywords as **one clean
   comma-separated string** (pdf-lib's `setKeywords` joins with spaces, so a single pre-joined element is
   passed), Creator/Producer = `CV Builder` (no version), creation/modification dates, catalog `/Lang`,
   custom properties as extra Info keys (reserved keys such as `Title` are skipped and reported).
5. **XMP** is built by us (`src/core/export/xmp.ts`): `dc:title`/`dc:description` as language alternatives,
   `dc:creator`, `dc:subject` bag, `dc:language`, `pdf:Keywords`, `pdf:Producer`, `xmp:CreatorTool`, dates, and
   custom properties as name/value pairs in a private namespace (keys may contain spaces/accents).
   Attached as an uncompressed `/Metadata` stream of the catalog.
6. **Verification after every export**: the written file is read back (`readPdfMetadata`) and compared field by
   field with what was meant to be written (`verifyPdfMetadata`, including the XMP title and custom
   properties). The UI shows ✔ or the list of mismatches. Non-PDF formats are verified by checksum.
7. **Reading order**: themes must not use positioned boxes (`position: absolute|relative|fixed|sticky`). Found
   while building theme C: Chromium paints positioned boxes after the normal flow, which moved every bullet to
   the end of the page's content stream (what ATS parsers read). Bullets now use a hanging indent; a unit test
   guards the base CSS and every built-in theme, and an E2E test checks the extracted text order.
8. **Live preview** = the same PDF (raw, without post-processing), rendered page by page with pdf.js in the
   renderer, debounced 500 ms. Page breaks in the preview are exactly those of the export.

## Consequences

- The hidden print window counts as a window: the main window's `closed` handler destroys it so the app still
  quits on Windows/Linux; tests no longer assume a single window.
- The standalone HTML is ~2.6 MB (four embedded TTFs). Acceptable for a self-contained file; subsetting can be
  added later if needed.
- PDF/A is not targeted (Chromium output is not PDF/A); the XMP is still well-formed and consistent with Info.
