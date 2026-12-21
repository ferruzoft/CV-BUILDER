# Compatibility & versions

Last review: **2026-12-18** (Phase 0). Re-run `npm run check:compat` before upgrading anything.

All versions are pinned **exactly** in `package.json` (`save-exact=true` in `.npmrc`) and locked in
`package-lock.json`. The full tree installs **without** `--force` or `--legacy-peer-deps`.

## Runtime

| Component          | Version                        | Notes                                                                                                                |
| ------------------ | ------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| Electron           | **45.8.2**                     | Latest stable (released 2026-12-18). Supported majors on that date: 45, 44, 43 → within the security support window. |
| ↳ bundled Node     | 24.24.0                        | Main-process code targets Node 24 APIs (`@types/node` pinned to 24.x to match).                                      |
| ↳ bundled Chromium | 156.0.8078.159                 | Renderer, `printToPDF` and PDF tagging come from this Chromium.                                                      |
| Node (tooling)     | ≥ 22.12 (dev machine: 24.14.0) | Required by Vitest 5 and electron-vite 6.                                                                            |

## Build, UI and tests

| Package                              | Version                | Compatibility checked                                                                     |
| ------------------------------------ | ---------------------- | ----------------------------------------------------------------------------------------- |
| electron-vite                        | 6.0.0                  | peer `vite ^6 \|\| ^7 \|\| ^8` ✔; Node ≥ 22.12 ✔                                          |
| vite                                 | 8.4.4                  | Uses Rolldown (`build.rolldownOptions`)                                                   |
| @vitejs/plugin-react                 | 6.3.1                  | peer `vite ^8` ✔ (Babel/React-Compiler peers are optional, not installed)                 |
| react / react-dom                    | 19.3.1                 | react-i18next, zustand and @dnd-kit all accept React 19 ✔                                 |
| typescript                           | **6.0.3**              | **Not 7.1.2**: typescript-eslint 8.76 requires `typescript >=4.8.4 <6.1.0` (see ADR 0001) |
| eslint / typescript-eslint           | 10.17.0 / 8.76.0       | peer `eslint ^8.57 \|\| ^9 \|\| ^10` ✔                                                    |
| eslint-plugin-react-hooks            | 7.1.1                  | peer accepts eslint 10 ✔                                                                  |
| prettier                             | 3.10.3                 |                                                                                           |
| vitest / @vitest/coverage-v8         | 5.1.2                  | peer `vite ^6.4 \|\| ^7 \|\| ^8` ✔, `@types/node ^22 \|\| >=24` ✔                         |
| @playwright/test                     | 1.66.1                 | `_electron.launch` verified against dev build **and** packaged `win-unpacked` app ✔       |
| electron-builder                     | 26.18.0                | Fuses (`electronFuses`) supported; packaged app passes the E2E suite ✔                    |
| zod                                  | 4.6.7                  | Also used to build validators from field definitions at runtime (ADR 0006)                |
| zustand                              | 5.1.0                  |                                                                                           |
| i18next / react-i18next              | 27.2.15 / 18.0.3       | peer `i18next >= 27.0.1`, `typescript ^5 \|\| ^6 \|\| ^7` ✔                               |
| @dnd-kit/core · sortable · utilities | 6.3.1 · 10.0.0 · 3.2.2 |                                                                                           |

## Export libraries

Since Phase 7 (ADR 0015) every runtime library is a **devDependency**: Vite bundles them into main and
renderer, and the package ships no `node_modules`. `npm audit --omit=dev` therefore audits nothing:
`check:compat` audits the packages the source imports plus their dependency closure instead.

| Package            | Version       | Notes                                                                                                          |
| ------------------ | ------------- | -------------------------------------------------------------------------------------------------------------- |
| docx               | 9.18.0        | Native DOCX generation; embeds the theme's TTF faces (verified in Word 365, ADR 0012). Pure JS.                |
| @cantoo/pdf-lib    | 2.11.1        | Maintained fork of `pdf-lib` (original last published 2022). Pure JS. See ADR 0003.                            |
| pdfjs-dist         | 6.5.438       | Text extraction ("what the parser sees") and visual regression. **devDependency**: bundled into the renderer.  |
| jszip              | 3.10.2        | Project zip export/import; reading `docProps/*.xml` when verifying DOCX metadata.                              |
| pixelmatch / pngjs | 8.0.0 / 7.0.0 | Visual regression tests only. pixelmatch is ESM-only: the CJS-compiled E2E loads it with a dynamic `import()`. |
| @xmldom/xmldom     | 0.9.12        | **devDependency** (2026-12-18): XML well-formedness of every DOCX part in unit tests. MIT, no dependencies.    |

### Native modules

None in the shipped app. `pdfjs-dist` declares `@napi-rs/canvas` as an **optional** native dependency for
Node; it is only installed as a dev dependency and is **not** packaged (the renderer has a real canvas).
`electron-builder` reports "installing native dependencies" but there is nothing to rebuild.

### ESM / CJS

`package.json` has no `"type": "module"`, so electron-vite emits **CJS** for main and preload.
This is required for the preload: with `sandbox: true` it must be a single self-contained CJS bundle
(`externalizeDeps: false` in the preload config). The renderer is ESM, bundled by Vite.

## Fonts

| Font       | License                                                                        | Source                                                                                                                         | Status                                                                                                                                                                                                                                      |
| ---------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Arimo 1.33 | SIL Open Font License 1.1 (verified 2026-12-18 in `googlefonts/Arimo/OFL.txt`) | Static TTFs (Regular, Bold, Italic, BoldItalic) from `googlefonts/Arimo/fonts/ttf`, in `resources/fonts/arimo/` with `OFL.txt` | **Bundled since Phase 2.** Metric-compatible with Arial/Helvetica (the reference designs). Embedded (subset) in PDFs by Chromium; embedded as data: URIs in the HTML export; shipped next to the app via `extraResources` with its license. |

User fonts (ADR 0022) are the user's files in `<userData>/fonts`, never shipped. The tests use **Atkinson
Hyperlegible** (Braille Institute, SIL OFL 1.1, unmodified, from `google/fonts/ofl/atkinsonhyperlegible`) in
`fixtures/fonts/` with its `OFL.txt`; it is not part of the app.

### Removed

- `react-hook-form` and `@hookform/resolvers` (Phase 1): the editor is generated from field definitions at runtime
  and autosaves on every change; see ADR 0007.
- `radix-ui` (2026-12-21, backlog item 22): installed in Phase 0, never imported — the app's dialogs, tabs and
  toggletips are its own components. Found with knip; its 69 packages left the lockfile.

Since Phase 3 the app also bundles **Carlito** (Calibri-compatible), **Lato** and **PT Serif**, all SIL OFL 1.1,
static TTFs from `google/fonts` (verified 2026-12-18; license files in `resources/fonts/<family>/OFL.txt`). See
ADR 0010.

## Licences

The app is MIT (ADR 0017). `check:compat` fails when a package that ships (the closure of what `src/`
imports, optional and type-only packages excluded) has a licence outside the allow-list in
`scripts/lib/shipped-packages.mjs`: MIT, ISC, BSD-2/3-Clause, Apache-2.0, 0BSD, Zlib, OFL-1.1, Unlicense,
CC0-1.0, or a dual licence offering one of them (`jszip` is MIT OR GPL-3.0: we take MIT). Fonts are SIL OFL
1.1, shipped with their licence texts. `npm run notices` regenerates `THIRD_PARTY_NOTICES.md` after any
dependency change; `verify` fails while it is stale.

## Upgrades deliberately NOT taken

| Package     | Pinned  | Latest  | Reason                                                                                                  |
| ----------- | ------- | ------- | ------------------------------------------------------------------------------------------------------- |
| typescript  | 6.0.3   | 7.1.2   | Blocked by typescript-eslint peer range `<6.1.0`. Revisit when typescript-eslint supports 7.            |
| @types/node | 24.19.5 | 26.6.12 | Must match Node 24 bundled in Electron 45; newer typings would allow APIs that do not exist at runtime. |

## Accepted audit findings

What ships in the app (the packages `src/` imports and their dependencies, as `check:compat` computes them):
**0 vulnerabilities** (2026-12-19).

`npm audit` (all, 2026-12-18): 12 moderate + 1 high, **0 critical**. All of them are transitive dependencies of
**electron-builder** (`app-builder-lib`, `@electron/asar`, `@electron/universal`, `dmg-builder`,
`electron-winstaller`, `glob`, `minimatch`, `semver`, `rimraf`, `temp`, `tar`), used only on the developer's machine
while packaging. None is shipped in the app.

- **tar (high)**: archive-extraction issues. electron-builder only extracts archives it downloads itself (Electron
  zips with checksum verification) or produces itself. We have no native modules, so `@electron/rebuild`/`node-gyp`
  extract nothing. Risk accepted.
- **glob / minimatch / semver (moderate)**: ReDoS / pattern-matching issues triggered by attacker-controlled patterns.
  Patterns come from our own `electron-builder.yml`. Risk accepted.
- `npm audit fix` (without `--force`) cannot resolve them; the "fix" npm proposes is a **downgrade** of
  electron-builder to 26.0.20, which is worse. Forcing transitive `overrides` could break packaging and is not done.

`npm run check:compat` fails on: any **critical** finding, any **high** in a package that ships in the app, or an Electron
major outside the support window.

## How to upgrade

1. `npm run check:compat` and read release notes of what you upgrade (Electron: also check its Node/Chromium).
2. `npm install -E <pkg>@<version>` (never `--force` / `--legacy-peer-deps`).
3. `npm run verify` (+ package and run E2E against the packaged app, see README).
4. Update this file and, if the decision is non-trivial, add an ADR.
