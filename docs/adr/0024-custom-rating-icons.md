# ADR 0024 — The user's own rating icons

- **Status:** accepted
- **Date:** 2026-12-20
- **Backlog:** item 8 (work package 9); decision D7

## Context

Ratings could only be drawn as stars, dots or bars. A dentist wants teeth, a gardener leaves: the owner asked
for any single-colour icon, with half units ("2.5 of 5 teeth") like the stars, in the PDF, HTML and Word files.
Word cannot draw our SVG, so the DOCX needs a picture of an arbitrary shape, made without Chromium.

## Spike (2026-12-20)

A pure-TypeScript path reader and scanline rasterizer was compared with Chromium's drawing of the same SVG
files (offscreen Electron, 96 px high, alpha > 50 % counted as ink):

| SVG (hand-made test files)                                    |      IoU with Chromium | Mean alpha difference |
| ------------------------------------------------------------- | ---------------------: | --------------------: |
| Tooth: cubics, shorthand curves, an arc, even-odd hole        |                  0.997 |              0.45/255 |
| Curves: quadratic + `T`, relative commands, compact arc flags |                  0.997 |              0.33/255 |
| Drawing-program style: class rules in `<style>`, nonzero hole |                  0.985 |              0.83/255 |
| Material-style ring, viewBox `0 -960 960 960`                 |                  0.966 |              1.56/255 |
| Outline-only icon (`fill="none" stroke=…`)                    | refused: _strokesOnly_ |                     — |

Word 365 then opened a DOCX with tooth pictures (navy and sidebar themes, full, half and empty units) without
a repair prompt and printed them as expected (converted to PDF over COM and inspected).

## Decision

- **A library, not a theme part (D7)**: `<userData>/icons/<id>.json`, one file per icon with its name, the
  name of one unit per language (for alt text: "2,5 de 5 muelas") and its shapes. Themes name a default icon
  (`ratingIcon`) for the new `icon` rating style; a variant can choose its own. A missing icon draws stars.
- **Nothing is copied from the SVG.** `iconFromSvg` reads the file with a small tag reader (no DOM in main),
  keeps filled `path`, `rect`, `circle`, `ellipse`, `polygon` and `polyline` with the fill, fill rule,
  transforms and visibility they inherit (presentation attributes, class rules of embedded style sheets, the
  `style` attribute), skips definitions, scripts, text, images, `use` and nested `svg`, and **generates** new
  path data: absolute `M`/`L`/`C`/`Z` only (arcs and quadratics become cubics), in a box 24 units high whose
  width follows the viewBox (aspect 1:4 to 4:1). Outline-only icons are refused with a reason.
- **Stored and shared icons are untrusted too.** The schema accepts only that path alphabet
  (`[MLCZ0-9 .-]`), checks that every path parses, that coordinates stay within ±1000 and that the icon has at
  most 6000 segments — the limits an imported SVG has. Theme zips carry their default icon as `icon.json`
  (adopted only when its id is the one the manifest names); project zips carry every icon. An icon id already
  in the library is kept, never replaced; a theme that fails to install takes its icon back out.
- **Drawing**: HTML/PDF draws each unit in its own nested `<svg>` viewport (clipped to the icon's box, no ids
  that could clash) with the theme's `star`/`starEmpty` colours; a half is the left half drawn again through
  a viewport half as wide. Word gets a PNG from the same geometry: curves flattened, nonzero/even-odd winding
  per shape by scanlines with prefix sums and binary search, edges filed in horizontal bands, 4×4
  supersampling, units clipped to their box. The ATS review counts icons as pictures, like stars.
- **Precision stays in half steps**; finer steps would change the rating model.
- **Deleting** an icon is refused while a theme names it (main checks) or a variant of the open project uses it
  (the renderer checks, since it has the project); it then goes to the system's recycle bin.

## Review findings fixed before commit

- A schema that only checked characters let a zip carry path data that broke or froze every DOCX export
  (40 s for one picture): the schema now parses and bounds it, and the rasterizer is fast enough for the
  largest accepted icon (0.5 s for five pictures).
- Lazy regular expressions stripping comments, processing instructions and style blocks took quadratic time
  on unterminated input (19 s on 512 KB): replaced by linear `indexOf` scans.
- Shapes reaching past the viewBox painted over the next unit in HTML/PDF while Word clipped them: every unit
  is clipped now.
- Very large coordinates produced exponent notation that failed the icon's own schema: refused with a reason.
- Renaming an icon dropped unit names in languages the form does not show: they are kept.

## Alternatives considered

- **Rasterizing the SVG with Chromium for Word**: exact, but export would depend on a window and the core
  would stop being pure (DOCX is built in `src/core`, tested in Node).
- **An SVG picture in the DOCX** (Word 2016+ shows `asvg:svgBlip`): still needs the PNG fallback for other
  readers, so it saves nothing.
- **Keeping the SVG and sanitizing it** (allow-list of elements and attributes): any slip copies markup into
  every exported CV; generating the path data leaves nothing to slip.
- **Icons inside a theme folder**: one icon could not serve several themes, and changing the theme would lose
  it.
- **Bundled icons**: licences and translations to maintain for a few professions; users bring their own from
  openly licensed sets.

## Consequences

- `use` references, nested `svg`, text and strokes are not drawn: icons that rely on them look incomplete or
  are refused — the icon list shows how each icon was read, and the preview shows it in the CV at once.
- A theme's icon that is missing on another computer falls back to stars until the user adds an icon.
