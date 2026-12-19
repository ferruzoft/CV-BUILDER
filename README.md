# CV Builder

Offline-first desktop app (Electron) to keep a CV as **structured, multilingual data** and export it in
several designs (themes), formats (PDF, DOCX, HTML, Markdown, ATS plain text, JSON / JSON Resume) and languages,
tailored per job application through **variants**.

No accounts, no servers, no telemetry: everything stays on your machine.

> Status: **Phase 5** done: variants (application profiles) with side-by-side comparison, file metadata
> edited before exporting and verified after, batch export with progress, ATS checks, "what the parser
> sees" and local job-offer matching. Earlier: PDF and Word export in themes A · Navy Executive,
> B · Teal Sidebar and C · Minimal ATS, theme editor, four bundled OFL fonts.
> See [docs/PLAN.md](docs/PLAN.md) for the roadmap.

## Requirements

- Node.js **≥ 22.12** (developed with 24.x) and npm 10+
- Windows 10/11 (primary), macOS or Linux

## Getting started

```bash
npm ci
npm run dev          # app with hot reload
```

Your real CV seed (`cv-seed.json`) is **git-ignored**. Place it in the project root; on first launch the app
offers to import it (or pick any JSON with "Import JSON file…"). In an installed app, put it in the app's data
folder or point `CV_BUILDER_SEED` at it. Tests use `fixtures/cv-fixture.json` (fictitious data) and never
auto-detect the real seed.

### Where your data lives

| OS      | Folder                                           |
| ------- | ------------------------------------------------ |
| Windows | `%APPDATA%\CV Builder\data\`                     |
| macOS   | `~/Library/Application Support/CV Builder/data/` |
| Linux   | `~/.config/CV Builder/data/`                     |

`cv.json` is the project (readable JSON, safe to keep in git or a backup); `backups/` holds automatic copies made
before migrations, imports and "start empty". Settings → "Open data folder" opens it.

## Scripts

| Script                 | What it does                                                                               |
| ---------------------- | ------------------------------------------------------------------------------------------ |
| `npm run dev`          | Run the app in development mode                                                            |
| `npm run build`        | Production build into `out/`                                                               |
| `npm start`            | Run the production build                                                                   |
| `npm run verify`       | **Full local check**: format, lint, typecheck, unit tests, build, E2E. Fails on any error. |
| `npm run check:compat` | Toolchain versions, Electron support window, `npm outdated`, `npm audit`                   |
| `npm test`             | Unit tests (Vitest)                                                                        |
| `npm run test:e2e`     | E2E tests (Playwright + Electron) against `out/` (run `npm run build` first)               |
| `npm run dist:win`     | Windows installers (NSIS + portable)                                                       |
| `npm run dist:mac`     | macOS dmg/zip (run on macOS)                                                               |
| `npm run dist:linux`   | Linux AppImage/deb/rpm (run on Linux, WSL2 or Docker)                                      |

See [docs/PACKAGING.md](docs/PACKAGING.md) for signing, notarization and testing the packaged app.

## Verifying on macOS and Linux (manual, no CI)

On a Mac, a Linux machine/VM, or WSL2 (Linux):

1. Install Node.js ≥ 22.12 and git. On Linux/WSL2 also install Electron's runtime libraries, e.g. on Ubuntu:
   `sudo apt install libnss3 libatk-bridge2.0-0 libgtk-3-0 libgbm1 libasound2t64 xvfb`.
2. Clone the repository and run `npm ci`.
3. Run `npm run verify`. On a headless Linux/WSL2 session, run it under a virtual display:
   `xvfb-run -a npm run verify`.
4. Optionally build the installers (`npm run dist:mac` / `npm run dist:linux`) and run the E2E suite against the
   packaged app as described in docs/PACKAGING.md.

## Themes

Built-in themes live in `themes/`; your own themes live in the app's data folder (`themes/`). A theme is a folder
with `manifest.json` (layout, tokens, display mode per section) and a stylesheet — copy a folder there to add one.
The Themes screen edits colors, font, sizes, margins and rating style with a live preview and saves the result
as a new theme (built-in themes are never modified). See [ADR 0010](docs/adr/0010-themes-a-b-and-theme-editor.md).

## Architecture

- `src/core` — pure, platform-agnostic logic (schema, resolver, renderers…), fully unit-tested.
- `src/main` — Electron main process: windows, security, persistence, export.
- `src/preload` — minimal typed bridge (`window.cvApi`).
- `src/renderer` — React UI, localized in es / pt / en.

Security baseline: [ADR 0005](docs/adr/0005-electron-security-baseline.md). Versions and compatibility:
[docs/COMPATIBILITY.md](docs/COMPATIBILITY.md). All decisions: [docs/adr](docs/adr).

Working on the repo with Claude Code: `CLAUDE.md`, the skills in `.claude/skills/` and the guards in
`.claude/settings.json` (see [ADR 0011](docs/adr/0011-claude-code-skills-and-guards.md)).
