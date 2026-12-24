---
name: export-pipeline
description: Work on CV Builder outputs — resolver, PDF (printToPDF, metadata, XMP, verification), DOCX, HTML, Markdown, ATS text, JSON / JSON Resume, file names and the export screen. Use this whenever you change how a CV is resolved, rendered or written to disk, add an export format, or the user mentions PDF, DOCX, Word, metadatos, ATS, "lo que ve el parser", JSON Resume or exportar.
when_to_use: Edits in src/core/resolver, src/core/render, src/core/export, src/main/export, src/main/render, or a new output format.
---

# Export pipeline

```
document + variant ──resolveCv──▶ ResolvedCv ──▶ renderHtml ──printToPDF (tagged)──▶ writePdfMetadata ──▶ readPdfMetadata/verify
                                             ├─▶ renderDocx ──finishDocx──▶ readDocxMetadata/verify
                                             ├─▶ Markdown / ATS text, HTML (fonts embedded)
                                             └─▶ JSON Resume
```

## Invariants (break one and a test or a reader notices)

- **One resolved model for every format.** Renderers never read the raw document; they take `ResolvedCv`
  (translated, filtered by the variant, ordered, dates formatted, raw dates kept for structured formats).
  Missing translations fall back to the default locale and are listed in `missingTranslations`.
- **PDF**: hidden sandboxed print window, document served once from `app://cv-builder/__render/<token>.html`
  with `script-src 'none'`; wait for `document.fonts.ready`; `generateTaggedPDF` + `preferCSSPageSize`.
  Post-process with a **full rewrite** (not incremental) so Chromium's "Skia/PDF"/"Chromium" Info is gone.
  Keywords are one comma-separated string; reserved Info keys are skipped and reported; our own XMP packet.
- **Verify after writing**: every export re-reads the file on disk and compares with what was meant to be
  written (PDF and DOCX metadata field by field, other formats by checksum). The UI shows the result.
- **Reading order** is what an ATS sees: no positioned boxes in HTML/CSS, semantic tags, ratings as SVG
  with `aria-label` (never ★ glyphs in text). E2E checks order with `indexOf` on extracted text.
- **Links**: `toLink()` and `emailLink()` (`src/core/resolver/resolve.ts`) decide what may be a link, for every
  format; anything else is text. Markdown targets go through `markdownTarget()` (ADR 0035).
- **File names**: the renderer proposes a bare name (`renderFilename` template); main reduces it with
  `safeFileName` and the folder comes from the native save dialog (or `CV_BUILDER_E2E_EXPORT_DIR` in tests).
- **Unsaved theme edits** (`themePatch`) apply to preview and export alike.
- **Metadata comes from the variant** (ADR 0013): `variantMetadata()` = proposal → document metadata →
  variant values for the language → placeholders. Writers read `meta.generator` ('' = privacy: omit it in
  every format) and `propertiesFor(meta, format)`; never hard-code "CV Builder" in a writer.
- **Variants and batch**: an export job is `inLocale(variant, locale)` × format. Batch export
  (`ExportBatch`) dedupes names with `uniqueFileNames`, verifies every file and reports progress per file.

## Adding a format

1. `EXPORT_FORMATS` and `FORMAT_EXTENSION` in `src/core/export/formats.ts`.
2. A pure renderer in `src/core/export/` consuming `ResolvedCv`, with unit tests on the fixture.
3. A `case` in `ExportService.build` (`src/main/export/export-service.ts`) and its verification.
4. UI strings `export.formats.<id>.{name,hint}` in es/pt/en; E2E that exports and inspects the file.

Details and the evidence behind these rules: [references/pdf.md](references/pdf.md) (ADR 0008),
[references/docx.md](references/docx.md) (ADR 0012).
