# ADR 0009 — Resolver, declarative themes and renderers

- **Status:** accepted
- **Date:** 2026-12-18
- **Phase:** 2

## Decision

### Resolver (`src/core/resolver`)

`resolveCv(document, variant, themeOptions)` returns a **ResolvedCv**: only what is shown, translated,
filtered, ordered and formatted. Every renderer consumes it, so content changes show up identically in PDF,
HTML, Markdown, text and JSON Resume (DOCX in Phase 4).

- Language: texts in the variant's locale; when missing, the **default locale** is used and the gap is listed
  in `missingTranslations` (shown in the preview and the Export screen). Nothing is left blank silently.
- Variants (model only in Phase 2; UI in Phase 5): section visibility/order/title, item visibility,
  `maxBullets`, `hideEndedBefore` (current entries always kept), text overrides, rating style. The base
  document is never modified.
- Items expose role accessors (`organization`, `title`, `dates`, `bullets`, `tags`, `rating`…) plus raw dates
  for structured exports, so themes lay out user-defined sections without code.
- Theme heading aliases (theme C: "Core Competencies") apply **only while the section still has its preset
  default title**; a title the user changed always wins.

### Themes (`themes/<id>/manifest.json` + stylesheet)

- Declarative manifest validated with Zod: layout, rating style, bundled font, tokens (font size, line height,
  colors, margins, sidebar width), header options, heading style, page-break rules and a **display mode per
  section role** (`paragraph`, `bullets`, `lines`, `detailed`, `compact`, `levels`, `inline`, `grid`,
  `stacked`), with defaults by section type for custom sections.
- The HTML renderer emits the same semantic structure for every theme; the theme stylesheet only styles it.
  Tokens become CSS variables (`--cv-accent`…), ready for the theme editor (Phase 3).
- Themes are discovered at runtime in `<resources>/themes` (built-in) and `<userData>/themes` (user):
  **copying a folder adds a theme without rebuilding**. Invalid folders and duplicate ids are reported, not fatal.
  A theme stylesheet cannot close `<style>` (neutralized) and the print page allows no scripts.
- Theme C · Minimal ATS reproduces the reference: single column, red accent, uppercase headings with rule,
  skills grouped by text level, inline languages, compact earlier experience, education without location.

### Ratings

Stars, dots and bars are **inline SVG** with `role="img"` and an accessible label ("4,5 de 5"), never text
glyphs, so ATS parsers do not read stray symbols. The text style uses the editable level labels.

### Other formats

- **HTML**: self-contained (fonts embedded), prints exactly like the PDF.
- **Markdown** and **ATS plain text**: one column, standard headings, levels as words, dates in one format.
- **JSON**: the project document (all languages). **JSON Resume** v1.0.0: export from the ResolvedCv (one
  language, filtered by the variant); import maps basics/work/education/skills/languages/certificates/awards/
  volunteer/projects into the generic model (no endDate = current; unknown skill levels stay unrated;
  interests/references/publications are reported as skipped). The import language is `meta.language` or `en`.

### File names

Templates such as `CV_{nombre}_{variante}_{idioma}.{ext}` (Spanish and English placeholders), ASCII
transliteration by default, Windows-invalid characters and reserved names (`CON`, `NUL`…) removed. The renderer
only proposes a name; main reduces it to a bare file name and the user picks the folder in a native dialog.
