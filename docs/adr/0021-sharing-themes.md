# ADR 0021 — Sharing themes: export, import and delete from the Themes screen

- **Status:** accepted
- **Date:** 2026-12-19
- **Backlog:** item 6 (work package 6)

## Context

Themes were already data — a folder with a manifest and a stylesheet, found when the Themes screen opens
(ADR 0009) — so a new theme never needed code. But "adding" one meant copying a folder by hand into the app
folder, and there was no way to hand a theme to someone else. Deleting user themes already existed (to the
system trash).

## Decision

- **A theme package** is a zip with a marker (`cv-builder-theme.json`), `manifest.json` and the stylesheet the
  manifest names, at the top level (`.cvtheme.zip`). Any theme can be exported, built-in ones included.
- **Import** (one button, one dialog) takes that zip or a theme folder through its `manifest.json` — the
  native dialog cannot pick files and folders at once. The input is untrusted, as with the project zip (ADR
  0014): zip ≤ 2 MB, ≤ 10 entries, no folders, no names JSZip had to clean (`../x`), only the marker, the
  manifest, its stylesheet and an optional README/LICENSE; sizes counted while unpacking (manifest 64 KB,
  stylesheet 256 KB); the manifest validated and its font bundled. A project zip or another JSON file is
  refused with a message saying what to pick.
- **Never overwrite**: an id is taken when a loaded theme uses it **or a folder has that name** (folders can be
  named differently from their theme's id — the review reproduced an import replacing such a theme). The
  theme is written to a staging folder (`.import-…`, ignored by the registry) and renamed into place under the
  first free id — `<id>`, `<id>-2`, `<id>-3`… with "(2)", "(3)" in its names; the rename fails if the folder
  appeared meanwhile, so concurrent imports cannot collide, and a failure leaves nothing half-written.
- **No remote references**: a stylesheet with `@import` or a `url(` other than `data:`/`#` is refused (an
  exported HTML would fetch it when opened — a tracker in a shared theme). As a second layer every standalone
  HTML export now carries its own CSP (`default-src 'none'`, inline styles, `data:` fonts and pictures), which
  also covers themes copied by hand or imported with a project zip; the bundled fonts were checked to load
  under it. A theme folder is read without following links.
- **Errors in the interface language**, one per reason (too large, damaged, invalid, not a theme, remote
  content, read/write).
- The list's actions (_Import a theme…_, _Open themes folder_) and the import result sit above the theme list,
  in view; _Export this theme…_ sits with the selected theme's actions.
- `src/main/themes/theme-package.ts` is pure Node and unit-tested; the open-file helper moved to
  `src/main/file-dialogs.ts`, shared with the project imports (and its E2E override).

## Alternatives considered

- **Replace a theme with the same id after a confirmation**: an imported theme could silently change every
  variant using the built-in one; a copy is always safe and easy to delete.
- **Importing fonts or images with a theme**: themes may only name bundled fonts for now; user fonts (backlog
  item 7) and rating icons (item 8) will extend the package format.
- **Folder import through a directory dialog**: a second button and dialog for the rarer case.

## Consequences

- Fonts and icons, when they arrive, add entries to the allow-list and a version bump of the marker.
- Deleting a theme still moves it to the system trash, also in E2E runs (fictitious themes only).
