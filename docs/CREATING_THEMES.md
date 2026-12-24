# Creating a theme

A theme is a **folder** with two files — `manifest.json` (layout, design tokens, how each section is shown,
Word settings) and a stylesheet — so adding one needs no code and no rebuild.

| Where                               | What                                                              |
| ----------------------------------- | ----------------------------------------------------------------- |
| `themes/<id>/` in the repository    | Built-in themes, shipped with the app (read-only for users)       |
| `<app folder>/themes/<id>/`         | Your own themes (Settings → _Open data folder_, then `../themes`) |
| Themes screen → _Save as new theme_ | Copies a theme with your edits into your own themes folder        |
| Themes screen → _Import a theme…_   | Installs a shared theme (`.zip`, or a folder's `manifest.json`)   |

The app folder (the one that contains the data folder) is `%APPDATA%\CV Builder` on Windows, `~/Library/Application Support/CV Builder` on macOS and
`~/.config/CV Builder` on Linux. The Themes screen re-reads the folder each time it opens; a folder with an
invalid manifest is listed with the reason instead of being loaded.

## Quick start

1. Copy `themes/minimal-ats` to `<app folder>/themes/my-theme`.
2. In `manifest.json`, set `"id": "my-theme"` (by convention the same as the folder name; ids must be unique) and a `name` per language.
3. Change tokens (colors, `fontSize`, margins) and the stylesheet; open the Themes screen to see it.
4. Check the warnings under the preview (contrast) and the _ATS review_ tab in Export.

## manifest.json

The schema is `src/core/themes/manifest.ts` (validated with Zod when the theme loads).

| Field                                  | Meaning                                                                                                                                                                                                                                   |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `schemaVersion`                        | `1`                                                                                                                                                                                                                                       |
| `id`, `name`, `description`, `version` | Folder name (lowercase, digits, dashes); texts per language (`{ "en": …, "es": …, "pt": … }`)                                                                                                                                             |
| `layout`                               | `single-column` · `banner-header` · `sidebar-left` · `sidebar-right`                                                                                                                                                                      |
| `ratingStyle`                          | `stars` · `dots` · `bars` · `icon` (one of the user's icons, named by `ratingIcon`; ADR 0024) · `text` · `hidden` (a variant may override it)                                                                                             |
| `font`                                 | A bundled family — `Arimo` (metrics of Arial), `Carlito` (Calibri), `Lato`, `PT Serif` — or one of the user's own fonts (Themes → _Add a font…_, ADR 0022)                                                                                |
| `tokens.fontSize`, `tokens.lineHeight` | Body size in pt (7–16) and line height (1–2)                                                                                                                                                                                              |
| `tokens.colors`                        | `text muted accent heading rule link star starEmpty`; for sidebars `sidebarBackground/Text/Accent`; for banners `bannerBackground/Text/Accent`                                                                                            |
| `tokens.margins`                       | `top right bottom left` in mm (page margins)                                                                                                                                                                                              |
| `tokens.sidebarWidth`                  | Sidebar width in mm                                                                                                                                                                                                                       |
| `header`                               | `contactSeparator`, `splitHeadline` (headline on two lines at " · "), `contact`: `inline` or `section` (+ `contactTitle`)                                                                                                                 |
| `headings`                             | `uppercase`, `rule`: `none` or `below`                                                                                                                                                                                                    |
| `pageBreaks`                           | `avoidInsideEntries`, `keepHeadingWithContent`                                                                                                                                                                                            |
| `sections.<role>`                      | Per section role (`summary`, `skills`, `languages`, `experience`, `earlierExperience`, `education`, `certifications`, `achievements`): `display`, `placement` (`main`/`sidebar`), `titleAlias`, `useShortTitle`, `hideRoles`, `separator` |
| `stylesheet`                           | The CSS file name in the folder                                                                                                                                                                                                           |
| `docx` (optional)                      | Word equivalent of what the CSS says (below)                                                                                                                                                                                              |

**Display modes** (`sections.<role>.display`): `paragraph`, `bullets`, `lines`, `detailed` (organization,
title, dates, bullets, tags), `compact` (one line + text), `levels` (grouped by text level), `inline`, `grid`
(two columns), `stacked` (name over rating). Sections you create yourself use a default for their type.

## The stylesheet

All themes share the same HTML; the stylesheet only styles it. Token values arrive as CSS variables:
`--cv-font --cv-size --cv-line --cv-text --cv-muted --cv-accent --cv-heading --cv-rule --cv-link --cv-star
--cv-star-empty --cv-sidebar-bg --cv-sidebar-text --cv-sidebar-accent --cv-banner-bg --cv-banner-text
--cv-banner-accent --cv-margin-* --cv-sidebar-width`.

Main classes: `.cv-header .cv-name .cv-headline .cv-contact .cv-contact-list .cv-section .cv-section--<role>
.cv-section__title .cv-display--<mode> .cv-entry .cv-entry--compact .cv-entry__head/__org/__loc/__dates/
__title/__bullets/__tags/__detail/__text .cv-list .cv-levels__row/__label .cv-inline .cv-grid .cv-stacked
.cv-rating--stars/--dots/--bars/--text .cv-footnote .cv-sidebar .cv-main`.

Rules that keep the PDF readable by applicant tracking systems (a test enforces the first two for built-in
themes):

- **Never use `position:`** (absolute, relative, fixed, sticky). Positioned boxes are painted after the rest,
  so their text comes out of order in the PDF.
- No text in images and no text the color of its background (the contrast check flags it as an error).
- No resources from elsewhere: no `@import`, no `@font-face`, no `image-set()`, `image()`, `cross-fade()`,
  `element()` or `src()`, and `url(...)` only with `data:` or `#fragment`. The app's CSP blocks them, exported
  HTML carries its own CSP, and the app refuses such a stylesheet (it would let a shared theme track who opens a
  CV). Fonts come from the manifest.
- No hidden or added text:
  - **Added text:** no `content:` other than `none`/`""`, no list markers with text, no `@counter-style`.
  - **Visibility:** no `opacity`, `visibility: hidden`, `transparent`, `filter`, `mix-blend-mode`, `clip`/`mask`,
    `transform`, `scale`, `zoom`, `overflow: hidden`, `line-clamp` or negative `text-indent`.
  - **Size:** fonts in `em`, `rem`, `%`, `px` or `pt`, none smaller than 0.5em, 50%, 6px or 5pt, no zero `line-height`, no zero size in the `font`
    shorthand.
  - **Colors:** text colors (`color:`) come only from the text tokens (`var(--cv-…)` except the `-bg` ones,
    `inherit`, `currentColor`). Backgrounds come only from the `-bg` tokens, `none` or a `data:` image. No custom
    properties of your own, so no token can be redefined. No color functions (`rgb()`, `color-mix()`…) and no colors
    with transparency. Colors in the manifest are `#rgb` or `#rrggbb`.

  Invisible text would still be in the PDF, where applicant tracking systems read it.

- **At-rules:** only `@media`, `@page`, `@supports` and `@charset`. No `@layer`, `@container`, `@property`,
  `@keyframes`…
- **Spelling:** no CSS escapes (`\`), and no comment marks (`/*`, `*/`) inside a string or a `url(...)`. Every
  `url(` needs its `)`, also one written in a comment. Comments themselves are ignored.
- **Length:** no declaration or list of selectors longer than 20,000 characters, not counting `data:` files.

The app applies these rules to every theme it loads: imported on its own, inside a project zip, or copied into
the themes folder by hand (a theme that breaks them is listed with the reason on the Themes screen). See ADR 0035.

## Word (`docx` block)

Word has no stylesheet, so the `docx` block repeats what matters, with defaults for anything left out:
`sizes` (name, headline, contact, sectionTitle, small, sidebar — multiples of `fontSize`), `headline`
(`bold`, `color` as a token name), `entryTitle` (`bold`, `italic`, `color`), `paragraphAlign` (`left`,
`justify`), `headerRule`, `spacing` (`section`, `entry`, `item` in pt), `padding` of the banner or sidebar
(pt), `plainTitleRoles`, `boldInlineNames`. Sidebars become a table whose dark column cannot reach the bottom
of the last page (ADR 0012).

## Sharing a theme

_Export this theme…_ writes `<id>.cvtheme.zip`:

```text
cv-builder-theme.json   marker ({ "format": "cv-builder-theme", "version": 1 })
manifest.json
<stylesheet>.css        the file named by "stylesheet"
fonts/<Style>.ttf       only when "font" is one of the user's fonts (up to four files)
```

A README and a LICENSE may be added for people; the app ignores them. _Import a theme…_ accepts that zip
(also without the marker) or a theme folder through its `manifest.json`, and treats it as untrusted: files at
the top level only, nothing else in the zip, the manifest valid and its font bundled with the app, the stylesheet
free of remote references, the zip at most 2 MB, the stylesheet at most 256 KB once unpacked. A theme whose id is already used gets a new one
(`navy-executive-2`) and "(2)" in its name — no theme is ever replaced (ADR 0021).

## Checking a theme

- Themes screen: live preview, contrast warnings, page count; _Save as new theme_ writes a valid copy.
- Export → _ATS review_ and _What the parser sees_.
- In the repository, built-in themes are covered by `tests/unit/core/themes.test.ts` (manifest, no
  positioned boxes, contrast) and the visual snapshots in `tests/visual/` (update them on purpose with
  `CV_BUILDER_UPDATE_SNAPSHOTS=1 npx playwright test tests/e2e/visual.spec.ts` and review the images).
