# CV Builder — notes for Claude

Offline-first Electron app that keeps one person's CV as structured, multilingual data and exports it
(PDF, DOCX, HTML, Markdown, ATS text, JSON / JSON Resume). Backlog and status: `docs/BACKLOG.md`; decisions:
`docs/adr/`; pinned versions and why: `docs/COMPATIBILITY.md`. Procedures live in `.claude/skills/`.

## Working with this user

- Reply in Spanish; code, docs, commit messages and skills stay in English (the repo's language). Three things exist
  in English, Mexican Spanish and Brazilian Portuguese, with the app's exact labels. A change users see updates the
  first two: the README (`README.md`, `README.es-MX.md`, `README.pt-BR.md`; ADR 0026;
  `tests/unit/readme-languages.test.ts` fails when they drift apart) and the user manual (`docs/manual/<en|es|pt>/`,
  pictures included; ADR 0027, `manual-upkeep` skill). The third, the release notes (`docs/releases/`), is written when
  the version closes.
- Work package by package (`phase-workflow` skill; packages and their order are in `docs/BACKLOG.md`) and stop
  after each one with a short summary — the user approves the next one.
- Never work on `main` (`release-workflow` skill): every change goes on the open version branch `vX.Y.Z`
  (`git branch --list 'v*'`), larger pieces on feature branches `vX.Y.Z-<slug>` merged into it first; the version branch reaches
  `main` only after the user approves, then it is tagged `vX.Y.Z` and released with notes in English, Spanish and
  Portuguese (`docs/releases/`). Inside a package, decide ambiguous points yourself and record them in an ADR;
  ask only when something blocks progress.

## Private data — the one rule with no exceptions

The user's real CV lives in the app's data folder (`%APPDATA%\CV Builder\data\`, which Claude may neither
read nor edit), in a git-ignored seed file in the project root and in `reference/` (name, contact data,
employers). None of it may reach a versioned file, test, doc, ADR, skill or commit message — not even part of
a company name in a comment. Tests and examples use `fixtures/cv-fixture.json` (fictitious, same shape).
`npm run check:privacy` (git pre-commit hook, Claude hook, first step of `verify`) compares versioned files
with the real data; `-- --history` scans the whole git history. Comparing output with `reference/` happens
only in the session scratchpad, and those files are deleted afterwards.

## Security

- The repository is public. A branch or pull request from someone else is read before anything of it runs (no
  install, no tests, no app), with the pull-request mode of the `security-audit` skill: it starts with
  `npm run security:scan -- main...<branch>` (red flags), then a person reads the whole diff.
- Audits and their fixes: `security-audit` and `security-fix` skills; reports and advisories in `docs/security/`
  (ADR 0034).

## Commands

- `npm run verify` — the full local gate (privacy, format, lint, typecheck, unit + coverage, build, E2E).
  There is no remote CI, so this is what "green" means.
- `npm run dev`, `npm run build`, `npm run check:compat`, `npm run dist:win|dist:mac|dist:linux`.
- `npm run manual:shots` / `npm run manual:videos` — regenerate the user manual's pictures / record its narrated
  videos (MP4 + captions in `docs/manual/videos/`, bundled with the app; needs ffmpeg, and Piper through
  `PIPER_PYTHON`/`PIPER_VOICES`) from the built app and the fixture (`manual-upkeep` skill).
- `npm run check:linux` — Docker, before a release or after a change only Linux sees: tests in Ubuntu, packages installed
  and opened on a clean Ubuntu and Fedora (`-- --packages` keeps them; ADR 0041). Docker only ever gets the versioned
  files: never mount this folder.
- `npm run check:update` — Windows, before a release: an update and an uninstall leave the person's data alone
  (test installers under another name; ADR 0038).
- After adding, removing or upgrading a dependency: `npm run notices` (regenerates `THIRD_PARTY_NOTICES.md`;
  `verify` fails while it is stale).
- E2E tests run the built app in `out/`: `npm run build` before `npx playwright test`. The suite in a third of the
  time: `--shard=1/3`, `2/3` and `3/3` at once, each with its own `--output`.

## Facts the code does not make obvious

- E2E/automation env vars: `CV_BUILDER_USER_DATA` (temp profile), `CV_BUILDER_E2E_IMPORT` (file offered for
  import on the welcome screen; the app never looks for one on its own), `CV_BUILDER_E2E_EXPORT_DIR` (exports without the save dialog), `CV_BUILDER_E2E_OPEN_FILE` (file opened instead of
  the open dialog — a JSON, a zip or font files separated by `|`; `:cancel` acts as a cancelled dialog), `CV_BUILDER_E2E_EXECUTABLE` (packaged app),
  `CV_BUILDER_E2E_SCALE` (fixed device scale factor for visual snapshots), `CV_BUILDER_E2E_SKIP_INTRO=1`
  (first-run setup and tour offer treated as seen; the E2E helper sets it unless `intro: true`),
  `CV_BUILDER_E2E_DIALOG_LOG` (startup problems written to that file as JSON lines instead of shown; ADR 0028),
  `CV_BUILDER_E2E_MIN_FREE_BYTES` (free-space threshold of the startup check, to force its warning),
  `CV_BUILDER_E2E_SLOW_START_MS` (holds the main window back, to see the loading screen; ADR 0037).
  Tests get the main window from `mainPage(app)`, not `app.firstWindow()`, which is the loading screen.
  Release builds (`npm run dist:*`, `--mode release`) ignore every `CV_BUILDER_E2E_*` and ship with the inspector
  fuse off; packaged E2E runs on a test build (`package-e2e.sh`), never published (ADR 0035).
- The repository's address contains the owner's user name, which `check:privacy` treats as private: it never goes
  in a versioned file (links to the repository's pages are relative, e.g. `../../releases/latest`).
- Interface language and appearance live in `<userData>/preferences.json`, owned by main and applied before
  the window opens (ADR 0018). Playwright emulates `prefers-color-scheme: light`: E2E that checks the
  appearance launches with `realColorScheme: true`.
- The portable is not electron-builder's own: `build/portable.nsi` (ADR 0037). Rebuild and open it after upgrading
  electron-builder. It shares `%APPDATA%\CV Builder` with the installed app.
- Windows is the primary platform. Native Windows has no Claude Code sandbox, so the guards are the deny
  rules and hooks in `.claude/settings.json`.
- TypeScript is held at 6.0.x on purpose (typescript-eslint's peer range), see ADR 0001.
