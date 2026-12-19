# CV Builder — notes for Claude

Offline-first Electron app that keeps one person's CV as structured, multilingual data and exports it
(PDF, DOCX, HTML, Markdown, ATS text, JSON / JSON Resume). Roadmap and status: `docs/PLAN.md`; decisions:
`docs/adr/`; pinned versions and why: `docs/COMPATIBILITY.md`. Procedures live in `.claude/skills/`.

## Working with this user

- Reply in Spanish; code, docs, commit messages and skills stay in English (the repo's language).
- Work phase by phase (`phase-workflow` skill) and stop after each phase with a short summary — the user
  approves the next one. Inside a phase, decide ambiguous points yourself and record them in an ADR;
  ask only when something blocks progress.

## Private data — the one rule with no exceptions

`cv-seed.json` and `reference/` hold the user's real CV (name, contact data, employers). They are
git-ignored and must never reach a versioned file, test, doc, ADR, skill or commit message — not even a
company name in a comment. Tests use `fixtures/cv-fixture.json` (fictitious). A pre-commit hook runs
`npm run check:privacy`; comparing output with `reference/` happens only in the session scratchpad, and
those files are deleted afterwards.

## Commands

- `npm run verify` — the full local gate (privacy, format, lint, typecheck, unit + coverage, build, E2E).
  There is no remote CI, so this is what "green" means.
- `npm run dev`, `npm run build`, `npm run check:compat`, `npm run dist:win|dist:mac|dist:linux`.
- E2E tests run the built app in `out/`: `npm run build` before `npx playwright test`.

## Facts the code does not make obvious

- E2E/automation env vars: `CV_BUILDER_USER_DATA` (temp profile), `CV_BUILDER_SEED` (seed offered on first
  run), `CV_BUILDER_SEED_AUTODETECT=0` (never pick up the real seed in the project root),
  `CV_BUILDER_E2E_EXPORT_DIR` (exports without the save dialog), `CV_BUILDER_E2E_OPEN_FILE` (file opened instead of
  the open dialog, e.g. a project zip), `CV_BUILDER_E2E_EXECUTABLE` (packaged app),
  `CV_BUILDER_E2E_SCALE` (fixed device scale factor for visual snapshots).
- Windows is the primary platform. Native Windows has no Claude Code sandbox, so the guards are the deny
  rules and hooks in `.claude/settings.json`.
- TypeScript is held at 6.0.x on purpose (typescript-eslint's peer range), see ADR 0001.
