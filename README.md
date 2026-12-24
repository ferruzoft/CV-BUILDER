# CV Builder

**English** · [Español (México)](README.es-MX.md) · [Português (Brasil)](README.pt-BR.md)

Offline-first desktop app (Electron) to keep a CV as **structured, multilingual data** and export it in
several designs, formats and languages, tailored per job application through **variants**.

No accounts, no servers, no telemetry: everything stays on your machine.

> Status: **MVP complete**; improvements under way, see the [backlog](docs/BACKLOG.md).

## What it does

- **One CV, many languages**: every text per language (es / pt / en to start, add others), with a panel of
  missing translations.
- **Your own structure**: sections and fields are data — create, retype, reorder or hide them from the
  editor; type changes never lose values; undo/redo for everything. Deleting or exporting asks first, and a notice
  says when it is done (with Undo).
- **Live preview** of the real PDF with zoom and a magnifier, also in a window of its own (a second screen)
  that follows your edits and fits its width.
- **Variants**: versions of the CV per kind of application (sections, items, limits, a different summary,
  language, theme, file name), compared side by side.
- **Three designs** (Navy Executive, Teal Sidebar, Minimal ATS) and a theme editor; new themes are folders.
  Your own fonts, and your own rating icon (a tooth for a dentist…) instead of stars. A shared theme that
  would load something from the internet, or that uses the usual tricks to hide or add text, is refused.
- **Exports**: tagged PDF, native Word (fonts embedded, ratings as pictures with alternative text),
  self-contained HTML, Markdown, ATS plain text, JSON and JSON Resume — one at a time or in batches.
- **File metadata** edited before exporting and **verified after**; ATS checks, "what the parser sees" and
  local job-offer matching.
- **CV readiness**: a figure from 0 to 100 % on Home and in the editor, with the next steps first (what each one
  adds and a button that takes you there) and a short note at 50, 80 and 100 %. The criteria and their weights are
  listed in the [manual](docs/manual/en/02-editor.md).
- **Safe data**: readable JSON, automatic backups, the whole project as a zip. Files you import are checked: a
  damaged one, or one made to do harm, is refused with the reason (in a JSON file, the line to fix and how to
  write it), and an accepted one says what was left out of it. Exported files carry no scripts, macros or unsafe links.
- **Your interface**: Spanish, Portuguese or English (menus included); light, dark or the system's
  appearance; a Home screen and a short guided tour, repeatable from Help → Tutorial.
- **Easy start**: a starter kit (example JSON, guide and an AI prompt to convert a PDF or Word CV) and a "?"
  explanation next to every technical term.

## Limitations and warnings

Read this before relying on the app for an important application.

- **Tested on Windows 10 (x64) only.** Every change runs the unit and interface tests there; the packaged app is
  tested at the end of each work package, and installing, updating and uninstalling before each release. Windows 11
  and the arm64 installer have not been run. **macOS has never been built or tested**: the configuration is there, but nobody has run
  the app on a Mac yet — expect problems, and please report them. **Linux is experimental**: the same tests (all but
  the comparison with the approved designs) run in Ubuntu 24.04, and its packages are installed and opened on a
  clean Ubuntu and Fedora, but all inside Docker; nobody has used the app on a real Linux desktop yet.
- **Unsigned installers, no automatic updates.** Windows SmartScreen (and macOS Gatekeeper) warn the first
  time; a new version is installed by hand. The Windows installers and the experimental Linux packages are published
  (in Releases); macOS ones are built locally.
- **Word files were checked in Microsoft Word 365 on Windows only.** LibreOffice, Google Docs, Pages and older
  versions of Word were not tested and may lay out the CV differently (side columns, spacing). The PDF is the
  reference.
- **The ATS review and CV readiness are guidance, not a guarantee.** They check what commonly trips applicant
  tracking systems; no one can promise how a particular employer's system reads a CV.
- **Accessibility**: keyboard use and screen-reader labels follow the usual practices, but the app has not been
  tested with a real screen reader (NVDA, Narrator, VoiceOver).
- **Your copies are your responsibility.** Everything stays on this computer, backups included (in the same
  folder). Keep a copy elsewhere with _Whole project (zip)_ in Settings. Uninstalling does not delete your data.
- **The starter kit's AI prompt**: the app sends nothing anywhere, but an online AI assistant receives whatever
  you paste or attach to it.
- **Fonts and icons you add** are used under their own licences, which are yours to respect; a font must allow
  embedding in documents. Rating icons must be single-colour SVGs with filled shapes (outlines, text and `use`
  are not drawn).
- **Ready-made texts exist in Spanish, Portuguese and English** (section titles, "Present", skill levels). Your CV
  can be in any language, but for others you type those texts yourself; month names come from the app's built-in locale data.

## Fonts, icons and themes to import

Where to find material CV Builder can import. Check each item's licence before you use it.

- **Fonts**: TrueType (`.ttf`) files whose licence allows embedding in documents and that have the Spanish and
  Portuguese accents — for example [Google Fonts](https://fonts.google.com) (download the family and use the files in its `static`
  folder), [Font Squirrel](https://www.fontsquirrel.com) and [The League of Moveable Type](https://www.theleagueofmoveabletype.com), mostly under the SIL Open Font License.
- **Rating icons**: single-colour SVGs with filled shapes — [Material Symbols](https://fonts.google.com/icons) (turn on _Fill_; Apache 2.0),
  [Tabler Icons](https://tabler.io/icons) (the filled set; MIT), [Phosphor Icons](https://phosphoricons.com) (the _Fill_ weight; MIT) and
  [Bootstrap Icons](https://icons.getbootstrap.com) (icons ending in `-fill`; MIT).
- **Themes**: a CV Builder theme is a `.cvtheme.zip` made with the app, so there is no outside catalogue yet: import
  one another user exported, or start from an included theme and save your own
  ([Creating a theme](docs/CREATING_THEMES.md)).

## System requirements

The installed app needs nothing else: it carries its own runtime (no Node.js, Java, .NET or environment variables
to set up), works without internet and, on Windows, installs for your user without administrator rights.

- **Windows** 10 or 11, 64-bit (x64 or ARM64). On an older Windows the installer stops with a message and a link
  to [update Windows](https://www.microsoft.com/software-download/windows11).
- **macOS** 13 Ventura or later, Intel or Apple silicon (not tested yet). An older macOS refuses to open the app:
  [how to update macOS](https://support.apple.com/en-us/108382).
- **Linux** 64-bit (x64; ARM64 packages are built on an ARM64 machine), a current Ubuntu, Debian or Fedora. The package names the few
  system libraries the app uses, and installing it adds any that is missing (that needs internet).
- **Disk**: about 400 MB for the app (the portable needs about 500 MB free in the temporary folder each time it
  opens), and about 100 MB free for your CV, its backups and exports. When it starts, the app checks that it can
  save in its data folder, that there is free space and that its own files are complete; if not, it says what to
  do, in your language.
- **To build it from source** (developers only): Node.js 22.12 or later and npm 10 or later
  ([download Node.js](https://nodejs.org/en/download); how to install it, on video:
  [Windows, macOS and Linux, in English](https://www.youtube.com/watch?v=zgG1wG2APBY),
  [Windows 11, in Spanish](https://www.youtube.com/watch?v=9_coxUjgp5w)). `npm run dev` checks them before starting, and `npm ci` when it finishes installing; both say what is missing.

## Install

Download the file for your system from [Releases](../../releases/latest). macOS installers are not published: build
them yourself, see [Packaging](#packaging).

- **Windows**: `CV-Builder-<version>-setup-x64.exe` (or `-arm64`) installs for the current user; or run
  `CV-Builder-<version>-portable-x64.exe` without installing (it unpacks itself each time: a few seconds, with a
  moving bar). They are unsigned: SmartScreen asks once (_More info → Run anyway_). To update, run the new
  installer: it says which version it replaces, and your CVs, themes, fonts and backups stay.
- **macOS** (not tested yet, see above): open the `.dmg` and drag the app to Applications. macOS blocks unsigned
  apps the first time: allow it in System Settings → Privacy & Security → _Open Anyway_ (on older versions,
  right-click → _Open_).
- **Linux** (experimental, see above): in the folder of the file, `sudo apt install ./CV-Builder-<version>-amd64.deb`
  on Ubuntu and Debian, or `sudo dnf install ./CV-Builder-<version>-x86_64.rpm` on Fedora. To update, do the same with
  the new file; your CVs, themes, fonts and backups stay.

How to use it: the **[user manual](docs/manual/en/README.md)**, with pictures — also inside the app (Help → User
Manual, F1).

### Where your data lives

| OS      | Folder                                           |
| ------- | ------------------------------------------------ |
| Windows | `%APPDATA%\CV Builder\data\`                     |
| macOS   | `~/Library/Application Support/CV Builder/data/` |
| Linux   | `~/.config/CV Builder/data/`                     |

`cv.json` is the project (readable JSON); `backups/` holds the automatic copies; your own themes, fonts and
rating icons live next to the data folder, in `CV Builder/themes/`, `fonts/` and `icons/`.
Settings → _Open data folder_ opens the data folder. Uninstalling the app does not delete these folders.

## Documentation

| Document                                                               | For                                                           |
| ---------------------------------------------------------------------- | ------------------------------------------------------------- |
| [User manual](docs/manual/en/README.md)                                | Using the app, step by step with pictures                     |
| [Creating a theme](docs/CREATING_THEMES.md)                            | New designs without code                                      |
| [Extending the schema](docs/EXTENDING_THE_SCHEMA.md)                   | New sections and fields (UI) and new field types, migrations  |
| [Packaging](docs/PACKAGING.md)                                         | Installers per OS, signing, testing the installed app         |
| [Compatibility](docs/COMPATIBILITY.md)                                 | Pinned versions and why                                       |
| [Security](SECURITY.md) · [How it is checked](docs/security/README.md) | Reporting a problem privately; audits and pull-request review |
| [Backlog](docs/BACKLOG.md) · [Decisions (ADRs)](docs/adr)              | Planned improvements and the reasons behind the design        |

## Development

Requirements: Node.js **≥ 22.12** (developed with 24.x) and npm 10+; Windows 10/11 (primary), macOS or
Linux.

```bash
npm ci
npm run dev          # app with hot reload
npm run verify       # the full local gate (there is no remote CI)
```

Your real CV stays out of git: import it once with _Import JSON file…_ and it lives in the app's data folder.
Tests and examples use `fixtures/cv-fixture.json` (fictitious data). `npm run check:privacy` (part of `verify`
and of a pre-commit hook) compares every versioned file with your real data and fails if any value appears;
`npm run check:privacy -- --history` does the same for the whole git history.

| Script                  | What it does                                                                                       |
| ----------------------- | -------------------------------------------------------------------------------------------------- |
| `npm run dev`           | Run the app in development mode                                                                    |
| `npm run build`         | Production build into `out/`                                                                       |
| `npm start`             | Run the production build                                                                           |
| `npm run verify`        | **Full local check**: privacy, format, lint, typecheck, unit tests + coverage, build, E2E + visual |
| `npm test`              | Unit tests (Vitest) with coverage                                                                  |
| `npm run test:e2e`      | E2E and visual tests (Playwright + Electron) against `out/` (run `npm run build` first)            |
| `npm run check:compat`  | Toolchain versions, Electron support window, `npm outdated`, `npm audit`, licences of what ships   |
| `npm run check:update`  | Windows: installs, updates and uninstalls a test copy and checks that the data stays               |
| `npm run check:linux`   | With Docker, on any system: the tests in Ubuntu, and the packages on a clean Ubuntu and Fedora     |
| `npm run security:scan` | Red flags in someone else's branch, read before running anything of it                             |
| `npm run notices`       | Regenerate `THIRD_PARTY_NOTICES.md` (`verify` fails when it is out of date)                        |
| `npm run dist:win`      | Windows installers (NSIS x64 + arm64) and portable `.exe`                                          |
| `npm run dist:mac`      | macOS `dmg` + `zip`, universal (run on macOS)                                                      |
| `npm run dist:linux`    | Linux `.deb` and `.rpm` (run on Linux or WSL2)                                                     |

Architecture:

- `src/core` — pure, platform-agnostic logic (schema, migrations, resolver, renderers, ATS, matching),
  fully unit-tested.
- `src/main` — Electron main process: windows, security, persistence, backups, export, printing.
- `src/preload` — minimal typed bridge (`window.cvApi`), every call validated with Zod in main.
- `src/renderer` — React UI, localized in es / pt / en.

Security baseline: [ADR 0005](docs/adr/0005-electron-security-baseline.md). Working on the repo with Claude
Code: `CLAUDE.md`, the skills in `.claude/skills/` and the guards in `.claude/settings.json`
([ADR 0011](docs/adr/0011-claude-code-skills-and-guards.md)).

## Packaging

| Script               | Targets                                              | Build it from                                                                                         |
| -------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `npm run dist:win`   | NSIS installers (x64, arm64) + portable `.exe` (x64) | Windows 10/11                                                                                         |
| `npm run dist:mac`   | `dmg` + `zip`, universal                             | macOS only                                                                                            |
| `npm run dist:linux` | `.deb`, `.rpm`                                       | Linux or WSL2 (`.rpm` needs `rpmbuild`); with Docker, any system: `npm run check:linux -- --packages` |

Output goes to `release/<version>/` (git-ignored). Details, signing, notarization and how the installed app was
tested: [docs/PACKAGING.md](docs/PACKAGING.md).

## Verifying on macOS and Linux (manual, no CI)

The code has no Windows-only dependencies (paths, file names and shortcuts are handled per platform), but only
Windows is verified end to end on every change. For Linux, `npm run check:linux` runs the unit and interface tests
and tries the packages inside Docker, from any system. On a Mac, a Linux machine or WSL2:

1. Install Node.js ≥ 22.12 and git. On Linux/WSL2 also Electron's runtime libraries and a virtual display,
   e.g. on Ubuntu: `sudo apt install libnss3 libatk-bridge2.0-0 libgtk-3-0 libgbm1 libasound2t64 xvfb` (plus `binutils` to
   build the `.deb` and `rpm` for the `.rpm`).
2. Clone the repository and run `npm ci`.
3. Run `npm run verify` (on a headless Linux/WSL2 session: `xvfb-run -a npm run verify`). Ubuntu 24.04 and later
   restrict Chromium's sandbox: if the app does not open there, do what its message says with `chrome-sandbox`. The
   visual snapshots are kept for Windows and skipped elsewhere; `CV_BUILDER_VISUAL=1` creates and compares that
   system's own set in `tests/visual/<platform>/`.
4. Build the installers (`npm run dist:mac` / `npm run dist:linux`) and run the E2E suite against the
   packaged app (see docs/PACKAGING.md).

## Licence

[MIT](LICENSE) © 2026 CV Builder contributors. The app includes third-party software and fonts under their
own permissive licences (MIT, Apache-2.0, SIL OFL…), listed with their texts in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and in Settings → About.
