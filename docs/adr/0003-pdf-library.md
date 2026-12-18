# ADR 0003 — PDF post-processing library: @cantoo/pdf-lib

- **Status:** accepted (risks to verify at the start of Phase 2)
- **Date:** 2026-12-18
- **Phase:** 0

## Context

PDFs are produced by `webContents.printToPDF` (real selectable text, Chromium layout, optional
`generateTaggedPDF`). Afterwards we need to write document metadata (Title, Author, Subject, Keywords, Creator,
Producer, dates, language) and custom properties, and to read them back for verification.

The brief suggests `pdf-lib`. Its last npm publish was **2022-05-12** (1.17.1): effectively unmaintained.

## Decision

Use **`@cantoo/pdf-lib` 2.11.1** (last publish 2026-09-15): an actively maintained, API-compatible fork of
`pdf-lib`, pure JavaScript, no native modules.

## Alternatives considered

- **pdf-lib 1.17.1**: abandoned; open issues around object streams and incremental saves will not be fixed.
- **Writing the Info dictionary by hand / incremental update**: possible fallback if post-processing breaks tagging.
- **qpdf / exiftool**: external native binaries; rejected (cross-platform packaging burden).

## Risks to verify at the start of Phase 2 (will be recorded in a follow-up ADR)

1. **Tagged PDF preservation**: loading and re-saving the `printToPDF` output must keep `/StructTreeRoot`,
   `/MarkInfo << /Marked true >>`, `/Lang` and marked content. Test: generate with `generateTaggedPDF: true`,
   post-process, then check the structure tree still exists and pdf.js extracts text in reading order.
   Fallback: append an **incremental update** containing only the new Info/Metadata objects.
2. **XMP**: pdf-lib does not generate XMP. We will build the XMP packet ourselves (dc:title, dc:creator,
   dc:description, pdf:Keywords, xmp dates, custom namespace for custom properties) and attach it as the
   `/Metadata` stream of the catalog, keeping it consistent with the Info dictionary.
3. **Keywords** must be stored as one clean comma-separated string (pdf-lib's `setKeywords([])` joins with a
   space by default — we will set the raw Info entry instead).
