# DOCX — requirements (Phase 4; complete this file with the decisions taken)

From the brief (§3, §6, §8, §10, §12):

- Native generation with the `docx` library (already installed, pinned in `package.json`) — not an HTML
  conversion. Consume the same `ResolvedCv` as every other format.
- **Visual parity with the PDF per theme**; where DOCX cannot do something (full-height sidebar of theme B),
  degrade in a controlled way and document it in an ADR.
- **Stars as PNG/SVG images with alternative text** (e.g. "4 de 5 estrellas") and the skill name as real
  text, so parsers never read loose symbols. Text rating style stays text.
- **Font**: embed the theme's TTF if the library allows it (`docx` has a `fonts` option); otherwise declare
  a fallback (`metricCompatibleWith` in `src/core/themes/fonts.ts`, e.g. Arimo → Arial) and document it.
- **Metadata** (core/app/custom properties): title, subject, author, last modified by, keywords,
  description, category, language, custom properties — and the same read-back verification as the PDF
  (read `docProps/core.xml`, `app.xml`, `custom.xml` with jszip).
- **Validity**: the file must open without errors (well-formed OOXML); test it (unzip + XML parse at
  minimum) and compare text content with the PDF.
- Reference DOCX files for A/B/C exist in `reference/` (real data — see the verify skill's
  reference-validation procedure).
