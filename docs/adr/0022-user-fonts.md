# ADR 0022 — The user's own fonts

- **Status:** accepted
- **Date:** 2026-12-19
- **Backlog:** item 7 (work package 7); decision D6

## Context

Themes could only name the four bundled fonts (a closed list in `src/core/themes/fonts.ts`, with hand-measured
line ratios), so a new font meant a code change and a rebuild. The owner wants users to add fonts, and to know
which fonts work.

## Spike (2026-12-19)

| Question                                                                                   | Result                                                                                                                                                                                                                                                         |
| ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Can we read names, style, embedding permission, metrics and coverage without a dependency? | Yes: a ~250-line reader of the sfnt tables `name`, `OS/2`, `head`, `hhea`, `cmap` (formats 4 and 12). On the 16 bundled files it returns the right family and style, `installable`, and line ratios equal to the hand-measured ones (Carlito 1.221 vs 1.2207). |
| Does Word use an embedded user font?                                                       | Yes: a DOCX embedding Atkinson Hyperlegible (not installed in Windows), converted to PDF by Word over COM, contains `___WRD_EMBED_SUB_45` in regular, bold, italic and bold italic — Word's name for an embedded font.                                         |

## Decision

- **Library**: `<userData>/fonts/<family-slug>/` with `font.json` (family, category, line ratio, licence
  text from name ID 13, files) and `Regular|Bold|Italic|BoldItalic.ttf`. Main loads it before the themes and
  registers it in `@core/themes/fonts` (bundled first, then user fonts); `findFont` and everything built on it
  (theme validation, CSS, DOCX line spacing) see both.
- **Adding a family** (Themes → _Typography_ → _Add a font…_, 1–4 files): each file is read and refused with a
  precise, localized reason — not a font, PostScript/CFF outlines (D6: Word embeds TrueType), a licence that
  forbids embedding (`fsType` restricted or bitmap-only), characters a CV needs are missing (the Spanish and
  Portuguese accents and the usual punctuation, listed), files of different families, no regular file, two
  files with one style, a bundled family, a family already added. Line ratio and category come from the
  regular file. Written to a staging folder and renamed into place; never over an existing folder. The new font
  is chosen for the theme being edited.
- **Missing styles** are not faked with the regular file: only the faces a family has are declared, so the
  browser and Word synthesize bold or italic.
- **Using it**: printing serves the files from `app://cv-builder/user-fonts/` (only inside that folder),
  standalone HTML embeds them as `data:` URIs, DOCX embeds them; caches are cleared when fonts change.
- **Deleting** moves the family to the system trash, refused while any theme uses it (the themes are named).
- **Travelling**: a theme zip carries `fonts/<Style>.ttf` when its font is a user font, and importing it adds
  the font (same validation) when the other computer lacks it; the project zip carries the fonts of the user
  themes and adds the missing ones. A font that is already there is kept, never replaced.
- **Family names are untrusted** (they come from font files and shared themes) and end up inside CSS strings
  and Word XML: only letters, digits, spaces and `' . _ -` are accepted — when adding a font, when loading the
  library, and in a theme manifest's `font`. As a second layer every piece of CSS inside the document's
  `<style>` goes through the same escaping as the theme's stylesheet. Found in review: a patched font name
  could close `<style>` and inject markup into every exported CV.
- **Hostile files fail cleanly**: a damaged character map is refused as "not a font" (it used to throw past the
  checks, and a project zip could end half-applied); a theme whose bundled font is not the one its manifest
  names is refused before anything is written, and a font added for a theme that then fails to install is
  removed again.
- Tests use Atkinson Hyperlegible (SIL OFL, unmodified) in `fixtures/fonts/`; it is not shipped.

## Alternatives considered

- **fontkit / opentype.js**: complete parsers (shaping, subsetting) for five table reads — a large dependency
  for what the app needs.
- **Accepting WOFF/WOFF2 and CFF OpenType**: fine for the PDF, but Word cannot embed them; a CV must look the
  same in both.
- **Using the regular file for missing styles**: a "bold" that is not bold; synthesis looks closer.
- **Deleting a font in use and falling back to the default**: themes would silently change.

## Consequences

- The reader only answers what CV Builder asks; fonts with exotic tables still render (Chromium and Word read
  them), the reader just needs `name`, `OS/2`, `head`, `hhea` and a Unicode `cmap`.
- Font licences are the user's responsibility; the app shows the licence text the font carries.
