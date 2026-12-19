# ADR 0010 — Themes A and B, theme editor and bundled fonts

- **Status:** accepted
- **Date:** 2026-12-18
- **Phase:** 3

## Decision

### Themes A · Navy Executive and B · Teal Sidebar

Both are plain folders (`themes/navy-executive`, `themes/teal-sidebar`) using the same renderer as theme C:

- **A**: `banner-header` layout. The navy band lives **inside** the page margins (as in the reference), so no
  full-bleed tricks are needed. Skills use the `grid` display (two columns, name left, stars right), languages
  `inline` with stars and a space separator (new optional `separator` per section style).
- **B**: `sidebar-left` grid. The sidebar is a grid item stretched to the row, so its dark background continues
  on every page the CV spans; `box-decoration-break: clone` repeats its padding on each page fragment (both
  verified in Chromium 156 output). New optional header options: `contact: "section"` (titled contact list) and
  `contactTitle`. Certifications use `useShortTitle` (full title when there is no short one). Hiding "Holistic
  Testing" as in the reference is done with a **variant** item override (Phase 5 UI), never in the theme.
- Reading order: sidebar first, then main content (DOM order). Theme C stays the ATS-safe choice; the ATS panel
  (Phase 5) will warn about columns.
- Validated locally (never committed) against `reference/` with the real seed in English: C, A and B fit in two
  Letter pages like the references, with the same structure. Remaining differences come from texts that were
  completed after the references were generated (see the brief).

### Theme editor (Themes screen)

- Edits **tokens only** (font, base size, line height, rating style, colors, margins, sidebar width; page size is
  the output setting): structure stays declarative in the manifest and stylesheet.
- Changes form an in-memory **draft patch** (`ThemePatch`) validated with `applyThemePatch`, which re-parses the
  whole manifest with Zod: a patch can never yield an invalid theme. The live paginated preview and the export
  use the draft (what you see is what you export); the Export screen says when unsaved changes are used.
- **Built-in themes are never modified**: "Save as new theme" writes a user theme folder
  (`<userData>/themes/<slug>/manifest.json` + a copy of the stylesheet). User themes can be updated in place or
  deleted (moved to the OS trash, recoverable). Only folders inside the user themes folder can be written or
  deleted.
- **Contrast checks** (WCAG 2.x) for the text/background pairs a layout actually uses: below AA → warning;
  below 1.5:1 → "practically invisible". Besides accessibility, this guarantees the generator never produces
  hidden text (keyword stuffing). It found a real issue in theme B (link color 3.6:1 on white), fixed.

### Bundled fonts (licenses verified 2026-12-18)

| Family   | Category   | Metric-compatible with | License (file shipped)                       |
| -------- | ---------- | ---------------------- | -------------------------------------------- |
| Arimo    | sans-serif | Arial                  | OFL 1.1 (`resources/fonts/arimo/OFL.txt`)    |
| Carlito  | sans-serif | Calibri                | OFL 1.1 (`resources/fonts/carlito/OFL.txt`)  |
| Lato     | sans-serif | —                      | OFL 1.1 (`resources/fonts/lato/OFL.txt`)     |
| PT Serif | serif      | —                      | OFL 1.1 (`resources/fonts/pt-serif/OFL.txt`) |

All four styles (regular, bold, italic, bold italic) are static TTFs from the `google/fonts` repository. The OFL
allows bundling and embedding (Chromium embeds subsets in PDFs; subsetting for document embedding is permitted
by the OFL FAQ). "Reserved Font Name" clauses only restrict _modified_ versions, which we do not ship. Tinos
(Times-compatible) was discarded because its folder had no license file. A unit test checks every bundled font
file is TrueType and ships its OFL text.

## Consequences

- Fonts add ~7 MB to the repository and the package (resources, not inside app.asar).
- Adding a font = add files + license + one entry in `src/core/themes/fonts.ts` (tests enforce the license file).
