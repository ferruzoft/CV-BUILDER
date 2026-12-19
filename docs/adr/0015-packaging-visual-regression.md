# ADR 0015 — Packaging, installed-app verification and visual regression

- **Status:** accepted
- **Date:** 2026-12-19
- **Phase:** 7

## Context

Phase 7 turns the app into installers for Windows (primary), macOS and Linux, proves the packaged and
installed app with the full E2E suite, adds visual regression for the three built-in themes and documents
the project. There is no remote CI (brief §12): everything is verified locally, on Windows end to end.

## Decision

- **The main process bundles its libraries.** `externalizeDeps: false` for the main build: docx,
  @cantoo/pdf-lib, jszip and zod go into `out/main/index.js` (≈ 2.7 MB). The package ships **no
  `node_modules`**; `app.asar` dropped from 45 MB to 7.4 MB. All runtime libraries are `devDependencies`
  (electron-builder copies `dependencies` into the package), so `dependencies` stays empty on purpose.
- **Icon**: `build/icon.svg` is the source, `build/icon.png` (1024 px, transparent corners) the input of
  electron-builder, which derives `.ico`, `.icns` and the Linux sizes.
- **One NSIS installer per architecture** (`buildUniversalInstaller: false`): the combined x64 + arm64
  installer doubled the download for nobody's benefit.
- **Installed-app verification on Windows**: silent per-user install into a temporary folder, the whole E2E
  suite against the installed executable (`CV_BUILDER_E2E_EXECUTABLE`), silent uninstall and checks that
  shortcuts and the uninstall entry are gone. The portable build re-launches itself as a child process that
  Playwright cannot attach to, so it gets a smoke test instead. Steps in `docs/PACKAGING.md`.
- **Visual regression** (`tests/e2e/visual.spec.ts`): the preview's canvas pixels (the same printed PDF the
  export writes, drawn by pdf.js) for each theme, Letter, English, 200 % zoom, fixed window size and a
  device scale factor forced to 1 through `CV_BUILDER_E2E_SCALE` (accepted only as a plain number). Compared
  with pixelmatch (threshold 0.1, at most 0.3 % of pixels may differ). The preview publishes what it last
  drew in `data-rendered="theme|pageSize|locale|zoom"`; the test waits for it because the preview stays
  "ready" during its debounce and would otherwise capture the previous theme. Snapshots are per OS
  (`tests/visual/<platform>/`, font rasterization differs); only Windows is kept, other systems opt in with
  `CV_BUILDER_VISUAL=1`. A page without a snapshot fails (a theme that grows a page), as does a snapshot
  without a page; only the first opt-in run on a system, or `CV_BUILDER_UPDATE_SNAPSHOTS=1`, writes them.
  Snapshots use the fictitious fixture only.
- **Electron security warnings are a test**: with `ELECTRON_ENABLE_SECURITY_WARNINGS` set in main, the app
  is reloaded and must log none (turning `webSecurity` off makes it fail). A packaged app never logs that
  checklist (with `webSecurity` off it stays silent too), so the test is skipped against a packaged
  executable rather than passing without checking anything; both builds use the same `webPreferences` and
  CSP from the same main code.
- **The privacy check also runs as a git pre-commit hook** (`.githooks/pre-commit`, enabled by
  `npm install` through the `prepare` script setting `core.hooksPath`), not only through Claude Code's hooks.
- **Linux packaging metadata**: `homepage` in `package.json` and `linux.maintainer` use the reserved
  `.invalid` domain — the `.deb` format requires them and the project has no public site or address.

## Alternatives considered

- **Playwright's `toHaveScreenshot` of the whole window**: also captures UI chrome, fonts of the UI and
  animations; the canvas holds exactly the printed pages, which is what a theme change affects.
- **Rasterizing the exported PDF in Node** (pdf.js + `@napi-rs/canvas`): a native module only for tests,
  and a second rendering path different from what the user sees.
- **Keeping `dependencies` and letting electron-builder copy `node_modules`**: works, but six times larger,
  and every transitive file becomes part of what ships.
- **Snapshots shared across systems**: anti-aliasing and hinting differ; a tolerance loose enough for that
  would miss real regressions.

## Consequences

- Adding a runtime library means adding it as a `devDependency`; a library that cannot be bundled (native
  code, files read at runtime) would need an exception here.
- After an intended visual change, `CV_BUILDER_UPDATE_SNAPSHOTS=1` rewrites the snapshots; look at them before
  committing.
- macOS was not built or run (no Mac available). Linux was checked in WSL2 (format, lint, typecheck, unit
  tests, build, AppImage); the `.deb` needs `binutils` on the build host and the Linux E2E run needs a display
  (`xvfb-run`). Both are documented as manual steps in the README.
