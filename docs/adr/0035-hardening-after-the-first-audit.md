# ADR 0035 — Hardening after the first security audit

- **Status:** accepted
- **Date:** 2026-12-23
- **Backlog:** item 31 (version 0.1.2, branch `v0.1.2-hardening`); decision D35 (accepted by the user 2026-12-23)
- **Report:** [docs/security/audit-2026-12-23.md](../security/audit-2026-12-23.md) — 21 findings, none critical
- **Supersedes:** the inspector trade-off of ADR 0005

## Context

The first full audit (ADR 0034) found that the Electron baseline holds and exports carry nothing active. The weak
spot was **what the app accepts from files**:

- a project that is saved but can never be loaded again;
- a JSON Resume that freezes the app;
- a shared theme that writes invisible keywords into the PDF.

It also found one risk kept on purpose: the Node inspector fuse, left on so Playwright could drive the packaged app.
Each fix below has a test that failed before it.

## Decision

### Limits on what a document may be

- **Free-form values** (item values, field defaults) are nested at most **32 levels**
  (`MAX_VALUE_DEPTH`, `src/core/model/schema.ts`).
- A section, and every list of an imported JSON Resume, holds at most **1000 items** (`MAX_SECTION_ITEMS`).
- A document is at most **5 MB** serialized, both as a file to import and over IPC (`MAX_DOCUMENT_BYTES`,
  `cvDocumentPayloadSchema` in every contract that carries a document). Whatever is saved can be imported again.
- Ids for imported items come from `idAllocator()`, which is linear; the old per-item copy of the id set was quadratic.

Any CV fits these limits by orders of magnitude; going past them means the file was made to hurt.

### What we ship is not what we test

- `electron-builder.yml` turns the **inspector fuse off**.
- The packaged E2E builds a separate, never-published copy with it on
  (`-c.electronFuses.enableNodeCliInspectArguments=true` in `package-e2e.sh`).
- The `CV_BUILDER_E2E_*` variables are read only through `testHook()` (`src/main/test-hooks.ts`). A build-time define
  compiles them off in `electron-vite build --mode release`, which `npm run dist:*` now use.
- `CV_BUILDER_USER_DATA` stays honoured: it moves the whole profile and picks no file. It is what the smoke test of
  an installed release uses.
- `scripts/check-release.mjs` ends every `dist:*` and fails a release when:
  - a binary's fuses differ from the configuration;
  - the inspector, `NODE_OPTIONS` or run-as-node is on;
  - the bundle was built with the hooks on.

  It reads the fuse wire and `app.asar` directly, so it needs no new dependency.

### One stylesheet policy for every theme

`src/core/themes/stylesheet-policy.ts` applies to themes from all three ways in: a theme import, a project zip, and
the registry. The registry covers themes copied by hand; a theme it refuses is listed with the reason.

It refuses:

- **CSS escapes**, after removing comments, so no rule can be spelled another way;
- **anything that fetches**: `@import`, `@font-face`, `image-set()`, `image()`, `cross-fade()`, `element()`, `src()`,
  and `url()` other than `data:` or `#`;
- **the usual ways to hide or add text**:
  - text added by the stylesheet: `content:` with text, list markers with text, `@counter-style`;
  - text hidden or shrunk: `opacity`, `visibility: hidden`, `transparent`, `clip`/`mask`, `filter`,
    `mix-blend-mode`, `transform`/`scale`/`zoom`, `overflow: hidden`, `line-clamp`, negative `text-indent`, fonts
    too small to read (including a zero size in the `font` shorthand), zero line height;
  - colors from outside the theme's tokens: text colors that are not text tokens, backgrounds that are not `-bg`
    tokens, custom properties (which could redefine a token), color functions, colors with alpha.

A user theme saved from `teal-sidebar` before 0.1.2 copied its one literal color. That exact declaration is upgraded
to the token on load, and the file is rewritten once (`upgradeLegacyStylesheet`).

Manifest colors are `#rgb` or `#rrggbb`. Theme import has a new error reason, `hiddenText`, in three languages. A
project zip also applies the registry's 256 KB stylesheet limit, so it no longer leaves folders the registry rejects.
The built-in themes pass; `teal-sidebar`'s sidebar footnote now uses its token color (white instead of `#c6d5d7`).

### Smaller fixes

| Finding | Change                                                                                                                                                                                                                                                                                                                                                                                            |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| -06     | The DOCX metadata reader unpacks each part through a stream that stops at 5 MB, and finds tags by scanning forward with `indexOf`.                                                                                                                                                                                                                                                                |
| -08     | Markdown link targets have `()[]<>\`, spaces and control characters percent-encoded. The profile e-mail is linked only when it is a plain address (`emailLink`). A `mailto:` link with parameters is text, in every format.                                                                                                                                                                       |
| -09     | Main returns messages through `describeError()`, which reduces absolute paths to their last name. The stores catch rejected IPC calls (`error.unexpected`). A failed start shows the error screen. _Inspect a file_ says "could not be read" in the interface language.                                                                                                                           |
| -10     | See "What we ship" above.                                                                                                                                                                                                                                                                                                                                                                         |
| -11     | See "Limits" above.                                                                                                                                                                                                                                                                                                                                                                               |
| -12     | The print window takes `secureWebPreferences()`. A unit test reads every `new BrowserWindow`.                                                                                                                                                                                                                                                                                                     |
| -13     | `openExternalSafely` opens the parsed `href`; `mailto:` must be one plain address. The main window loses the unused `openExternal` bridge, and `window.open` reaches the browser only from the manual window. That window opens only the addresses written in the manual (`src/shared/manual-links.ts`, compared whole): the windows share one bundle, so any other address could carry data out. |
| -14     | `/fonts/` and `/user-fonts/` serve `.ttf`/`.otf` only, with `default-src 'none'`. Every `app://` file is resolved through links (`resolveInsideReal`). Device names and trailing dots or spaces are refused.                                                                                                                                                                                      |
| -15     | A project-zip entry whose name the zip library had to clean is refused.                                                                                                                                                                                                                                                                                                                           |
| -16     | A font whose `font.json` would not load again is not installed.                                                                                                                                                                                                                                                                                                                                   |
| -17     | The development request filter compares origins.                                                                                                                                                                                                                                                                                                                                                  |
| -18     | `check-release` names the fuses itself, so the audit no longer depends on `@electron/fuses` knowing the newest one.                                                                                                                                                                                                                                                                               |
| -19     | A project zip's entry count is read from its end-of-central-directory record before the directory is parsed.                                                                                                                                                                                                                                                                                      |

### Accepted, not fixed

- **SA-20261223-20** — JSON and JSON Resume share a default file name. The save dialog asks before overwriting, and
  batches make names unique. Changing extensions touches templates, dialogs and batches for a usability nit; it
  goes to the backlog as an idea.
- **SA-20261223-21** — one known match in the git history. Rewriting published history is the owner's decision.
- **Technical details after a localized sentence** stay in English. They tell someone what is wrong; they carry no
  paths. (An imported JSON file now says it in the person's language: ADR 0040.)
- **Hidden text the policy cannot see.** CSS has more ways to hide text than any list: a box of zero width with
  `overflow: hidden`, or a background painted in the text's own token color. The policy blocks the common ones, and
  contrast is checked between the manifest's colors. A check that compares the rendered page with the PDF's text
  layer would close the rest; it is left for a later version.
- **Build-tool advisories** — `docs/security/advisories.md`.

## Found in review

The independent review (`review` skill) found three important problems and two nits, all fixed with tests:

- **Errors thrown by a handler** went through the IPC registrar unchanged, so a Node error with a full path still
  reached the window. The new catches would even show it. The registrar now passes every handler error through
  `describeError`, and the save indicator uses the same text.
- **User themes saved from `teal-sidebar` in 0.1.0 or 0.1.1** carried the literal color the policy refuses. They
  would have stopped loading after the upgrade; hence `upgradeLegacyStylesheet`.
- **Cheap bypasses of the stylesheet policy**: redefining a token (`--cv-text: #fff`), a background token as text
  color, list markers with text, `@counter-style`, `font: 0/0 a`, `scaleX(0)`, `scale: 0`. Hence the rules on custom
  properties, `-bg` tokens, backgrounds, list markers, tiny fonts, transforms, zoom and overflow.
- **Zip64** archives skipped the early entry count. The count now reads 0xffff, which is over the limit.
- **Unquoted Windows paths with spaces** kept part of the folder. Now everything up to the last separator goes.

Also from the review: a project-zip import that fails after replacing the project reloads the window from disk. That
way the next autosave cannot put the old document back.

## Completed by the second audit

The [second audit](../security/audit-2026-12-23-b.md) (same day) tried every fix above again and found ten that
covered the case reported and not its neighbours. All were finished, each with a test that failed first:

- **Counts, not only sizes** (-25, after -02). A 3 MB project could still freeze the app at every start. A
  document now holds at most 100 sections of 100 fields, 10,000 items in all, 50,000 values (items × fields, plus every
  entry written inside a value), 500 variants and 2000 text overrides in each. The resolver looks overrides up in an
  index instead of searching them for every field.
- **What multiplies** (-25, found in review). A label, a title or a file name's `{nombre}` is written once and drawn
  many times. A text of the document has at most 100 languages (an item's own values are free-form, and count as
  values). A section named twice in a variant's order is drawn once. Templates, the values put in them, file names and
  the project type of a JSON Resume are cut at a length no real one reaches. See _Refuse or cut_ below.
- **The size of what is saved, not of the file** (-26, after -01 and -11). A file under 5 MB could become a document over
  it once written again, which then never loaded. `parseDocument` now applies the limit to the text as it is saved, so
  nothing is accepted that could not be read back. A variant sent on its own and theme ids are bounded too (-32).
- **Comments in the stylesheet policy** (-27, after -04, -05 and -07). Comment marks inside a string or a `url()` hid
  whole rules from the policy. It now reads strings and comments as a browser does and refuses a stylesheet where the
  two could be confused. Of the at-rules, only `@media`, `@page`, `@supports` and `@charset` pass. A declaration longer
  than 20,000 characters is refused, `data:` files aside: some rules took seconds on an endless one.
- **Every fuse** (-31, after -03 and -18). A macOS universal binary has one fuse wire per architecture and only the first
  was read. All are, and a fuse without a name here is printed.
- **Theme zips count their entries first too** (-33, after -19).
- **Messages** (-30, after -09): see ADR 0036.

### Refuse or cut

A second review tried those fixes and found that one refused documents the app makes itself: labels had a limit of 500
characters in the schema, but the editor lets a person type more, and 0.1.1 saved them. The rule since then:

- **The schema refuses only what no one can make by using the app**: counts far above any CV, the size of the file.
- **What is too long only because it repeats is cut where it is drawn**, and the document keeps it whole. Labels are cut
  to 500 characters once all those drawn add up to 2,000,000; a headline is split in at most 10 parts; an offer names at
  most 20 hidden items per term. A rating icon is drawn once in the page and referred to by every star.
- **A value of the wrong shape counts as empty.** The schema cannot check an item's values against its field without
  refusing files that 0.1.1 accepted, so every place that reads one checks it (`fittingValue`, `asDateRange`,
  `isFilled`). A name such as `constructor` is only ever looked up among the document's own names.
- **A screen that fails says so.** An error while drawing left the window blank, at every start. It now stays inside
  `ScreenBoundary`: the other screens work, and Settings has the backups.

Measured on the built app with six documents at these limits: every screen opens in less than 3 seconds, most in less
than one. A single action on such a document (a Word export with thousands of 500-character labels, the ranking of 500
variants) can still take longer; it ends, and the project stays usable.

## Alternatives considered

- **Keep the inspector fuse and document it** (ADR 0005). Turning it off costs a second build only for tests.
- **Exempt built-in themes from the policy.** Changing one built-in color was cheaper than keeping two sets of rules.
- **Sanitize hostile CSS instead of refusing it.** A cleaned stylesheet is a different theme from the one the author
  shared, and the person would not know why it looks different. Refusing with a reason is clearer (`security-fix`
  skill: prefer rejecting to cleaning).
- **Adding `@electron/fuses` as a direct dependency for the check.** Reading a fixed sentinel and one byte per fuse
  needs no package.

## Consequences

- Releases ship without the inspector or the test hooks, and `check-release` fails the build if either comes back.
  The packaged E2E keeps running on its own test build.
- A theme that used escapes, remote resources, color functions or literal text colors is refused on import and
  reported by the Themes screen. `docs/CREATING_THEMES.md` lists the rules.
- Documents over 5 MB, values nested past 32 levels, sections past 1000 items and the counts above are refused; the
  message says how many there are, the limit and where (ADR 0040).
- Every `app://` request resolves symlinks first, a few microseconds each.
