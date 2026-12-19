# Theme manifest reference (schemaVersion 1)

Source of truth: `src/core/themes/manifest.ts`. Examples: `themes/minimal-ats`, `themes/navy-executive`,
`themes/teal-sidebar`.

| Field                                                      | Meaning                                                                                                                                                                              |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `id`, `name`, `description`, `version`                     | Readable id (folder name), localized texts                                                                                                                                           |
| `layout`                                                   | `single-column` · `banner-header` · `sidebar-left` · `sidebar-right`                                                                                                                 |
| `ratingStyle`                                              | Default `stars` · `dots` · `bars` · `text` · `hidden` (a variant may override)                                                                                                       |
| `font`                                                     | A family from `BUNDLED_FONTS` (Arimo, Carlito, Lato, PT Serif)                                                                                                                       |
| `tokens.fontSize` / `lineHeight`                           | pt / unitless                                                                                                                                                                        |
| `tokens.colors`                                            | `text muted accent heading rule link star starEmpty` + optional `sidebar*`, `banner*`                                                                                                |
| `tokens.margins`                                           | `top right bottom left` in mm → `@page` margins                                                                                                                                      |
| `tokens.sidebarWidth`                                      | mm (sidebar layouts)                                                                                                                                                                 |
| `header.contactSeparator`                                  | Between contact items in `inline` mode                                                                                                                                               |
| `header.splitHeadline`                                     | Headline split on " · " into `.cv-headline__part--1/2`                                                                                                                               |
| `header.contact`                                           | `inline` (one line) or `section` (titled list, `contactTitle`)                                                                                                                       |
| `headings.uppercase` / `rule`                              | Section title style (`none` or `below`)                                                                                                                                              |
| `pageBreaks.avoidInsideEntries` / `keepHeadingWithContent` | Pagination rules (classes on `<body>`)                                                                                                                                               |
| `sections[role]`                                           | `display`, `placement` (`main`/`sidebar`), `titleAlias`, `useShortTitle`, `hideRoles`, `separator`                                                                                   |
| `stylesheet`                                               | CSS file name in the folder                                                                                                                                                          |
| `docx` (optional)                                          | What the CSS says, for Word: `sizes` (em), `headline`, `entryTitle`, `paragraphAlign`, `headerRule`, `spacing` (pt), `padding` (pt), `plainTitleRoles`, `boldInlineNames` (ADR 0012) |

Display modes: `paragraph`, `bullets`, `lines`, `detailed` (org/title/dates/bullets/tags), `compact`
(org – title, then text), `levels` (grouped by text level), `inline`, `grid` (2 columns), `stacked`.
Custom section roles fall back to `defaultDisplay(type, ratingStyle)`.

CSS variables from tokens: `--cv-font --cv-size --cv-line --cv-text --cv-muted --cv-accent --cv-heading
--cv-rule --cv-link --cv-star --cv-star-empty --cv-sidebar-bg --cv-sidebar-text --cv-sidebar-accent
--cv-banner-bg --cv-banner-text --cv-banner-accent --cv-margin-* --cv-sidebar-width`.

Main classes: `.cv-header .cv-name .cv-headline .cv-contact(__item) .cv-contact-list .cv-section(--<role>)
.cv-section__title .cv-display--<mode> .cv-entry(--compact) .cv-entry__head/__org/__loc/__dates/__title/
__title-inline/__bullets/__tags/__detail/__text .cv-list .cv-levels__row/__label .cv-inline(__item/__name)
.cv-grid(__name) .cv-stacked(__name) .cv-rating(--stars/--dots/--bars/--text) .cv-footnote .cv-sidebar .cv-main`.
