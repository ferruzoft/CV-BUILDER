---
name: theme-authoring
description: Create, tune or fix CV Builder themes — the declarative theme folders (manifest.json + stylesheet), the HTML renderer, base CSS, rating graphics, bundled fonts and the theme editor. Use this whenever you touch themes/, src/core/themes or src/core/render, add a font, or the user talks about a design, tema, colores, tipografía, márgenes, barra lateral, estrellas, or matching a reference design.
when_to_use: New theme or layout; visual mismatch with reference/; new font; theme editor fields; contrast or page-count problems.
---

# Theme authoring

A theme is a folder: `manifest.json` (validated by `themeManifestSchema` in `src/core/themes/manifest.ts`) plus
its stylesheet. The renderer emits the same semantic HTML for every theme; the manifest picks layout,
tokens and a display mode per section role; the stylesheet only styles classes. That is what lets users
add a theme by copying a folder into `<userData>/themes` — keep logic out of themes.

Field reference and class names: [references/manifest.md](references/manifest.md).

## Rules that protect the output

- **No positioned boxes** (`position: absolute|relative|fixed|sticky`) in base CSS or theme CSS: Chromium
  paints them after the normal flow, which scrambles the PDF reading order an ATS sees. A unit test fails
  on it for every built-in theme. Use grid/flex, hanging indents, `box-decoration-break: clone`.
- **Contrast**: `themeContrastIssues()` must return nothing for built-in themes (AA; < 1.5:1 counts as
  hidden text, which the app must never produce). Mind links: they can appear in the main column.
- **The stylesheet policy** (`src/core/themes/stylesheet-policy.ts`, ADR 0035) applies to every theme, built-in ones
  included: text colors only from the text tokens, backgrounds only from the `-bg` ones, no custom properties, color
  functions, escapes, `content` text, `opacity`, `transform` or `overflow: hidden`, nothing that fetches. Need a new
  color? Add a token to the manifest schema. The rules for authors are in `docs/CREATING_THEMES.md`: change both.
- **Built-in themes are never modified at runtime**; the editor saves copies as user themes.
- **Heading aliases** (`titleAlias`) only replace a section title that is still its preset default.
- **Content decisions are not theme decisions**: hiding an item (e.g. a certification) is a variant setting.
- Sidebar layouts: the sidebar is a stretched grid item, so its background continues on every page;
  clone its padding per fragment.

## Matching a reference design

Use the `verify` skill, visual level: export with `.claude/skills/verify/scripts/export-cv.cjs`, read both PDFs, compare
structure first, then measure (≈111.8 px per inch at the Read tool's width) and change **tokens**
(font size, line height, margins, entry spacing) before CSS. Accept when the page count and structure
match; texts that grew since the references explain small differences.

## Adding a font

Static TTFs for regular/bold/italic/bold-italic from an official source, the license file next to them
(OFL or Apache; record it in `docs/COMPATIBILITY.md` and an ADR), one entry in `BUNDLED_FONTS`
(`src/core/themes/fonts.ts`) with `category`, `metricCompatibleWith` when there is one (DOCX fallback) and
`lineRatio` (hhea ascender − descender + line gap over units per em; Word line spacing depends on it).
`tests/unit/fonts.test.ts` checks the files are TrueType and ship their license.

## Rating graphics and the user's icons

Every graphic style has two drawings that must agree: inline SVG for HTML/PDF (`rating-graphics.ts`) and a PNG
for Word (`rating-raster.ts`, same geometry, units clipped to their box). The `icon` style draws the user's
icon (ADR 0024): shapes only ever come from `iconFromSvg` or a file that passed `ratingIconSchema` (M/L/C/Z
path data, parsed and bounded) — never put SVG markup from a file into a CV. A theme names its default icon
with `ratingIcon`; a missing icon resolves to stars.
