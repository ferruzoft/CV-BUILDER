# ADR 0034 — Security: audit, fixes and review of other people's changes

- **Status:** accepted
- **Date:** 2026-12-23
- **Backlog:** item 30 (version 0.1.2, branch `v0.1.2-security-skills`); decision D34 (accepted by the user 2026-12-23)

## Context

The owner asked for a skill that audits the app's security and another that applies its recommendations, mapping
third-party vulnerabilities to `deps-upgrade`; for checks that imports reject damaged or hostile files and that exports
never carry malware; and — the repository being public — for an analysis of pull requests before they are trusted.
Written in this repository, nothing downloaded.

Until now the rules lived in ADR 0005 (Electron baseline), ADR 0025 (IPC roles), the `ipc-channel` skill and, among
other things, the `review` skill. Nothing described a whole audit, kept its results, or protected the project against a
malicious change from outside.

## Research (2026-12-23)

- Electron's own security checklist (electronjs.org, "Security", read for Electron 45: 20 recommendations, plus the
  fuses page). The app already follows the recommendations that apply; the inspector fuse stays enabled on purpose for
  the packaged E2E (ADR 0005) — the audit reports it as an accepted risk every time.
- Packages that run scripts on install: `npm query` did not list them here; `hasInstallScript` in `package-lock.json`
  does (two, both dev-only: `electron-winstaller`, `fsevents`).
- Fuses of the packaged app read with `npx --no-install @electron/fuses read --app …` (version 1.8.0, already a
  dependency of the packager): they match `electron-builder.yml`.

## Decision

- **`security-audit` skill**: a threat model of this app (assets, adversaries, every entry and exit with its code and
  defences), a checklist A–F with what to look at and what counts as evidence (Electron baseline, IPC, every importer,
  every export format's active content, dependencies and supply chain, build and repository), a report template
  (`docs/security/audit-YYYY-MM-DD.md`, findings `SA-YYYYMMDD-NN` with severity) — and a **pull-request mode**.
- **Pull-request mode**: the change is fetched as a branch and **read before anything of it runs** — no install (install
  scripts run on the reviewer's computer), no tests, no app. `npm run security:scan -- <base>...<head>`
  (`scripts/lib/pr-scan.mjs`) reads only `git diff` and flags network access, code execution, weakened Electron or CSP
  settings, IPC changes, install scripts, dependencies and lock-file sources, hidden code (encoded strings, very long
  lines, binaries outside the expected folders), and changes to the repository's guards, CI workflows or the
  instructions an AI follows. A person decides on every flag and reads the whole diff; only then, if acceptable, the
  change runs in an isolated clone with `npm ci --ignore-scripts`.
- **`security-fix` skill**: a finding becomes a test that fails first, the smallest fix at the boundary that owns the
  input, verification, independent review, and an ADR when it is a decision; third-party advisories are triaged
  (ships? reachable? fixed version?) in `docs/security/advisories.md` and upgraded through `deps-upgrade` — never
  `npm audit fix --force`.
- **`SECURITY.md`**: how to report a problem privately (GitHub's private reporting form, a relative link so no
  repository address is written down), in English with a line in Spanish and Portuguese; linked from the three READMEs.
- `CLAUDE.md` states the pull-request rule; `release-workflow` scans the version's changes before closing it; trigger
  evals for both skills.

## Found in review

Every point was reproduced by the reviewer with crafted diffs and a throwaway repository, and now has a test:

- The command ignored its range unless `--out` was also given (it scanned origin/main...HEAD instead); arguments are now
  parsed by `parseArgs`.
- A malicious change could slip past the scan: an added line starting with `++` was taken for a file header; a file
  name git quotes (accents) or with spaces lost its lines to the previous file; one NUL byte made a `.js` file in an
  "expected binaries" folder unreadable; renaming a guard out of its path went unseen. The scan now tracks hunks, reads
  quoted and spaced names, flags any header it cannot read, accepts binaries only of picture, video and font kinds, and
  judges both names of a rename. The command fixes git's prefixes and disables text conversions and external diff
  programs, which a `.gitattributes` in the change could otherwise use.
- Unwatched places that run things by themselves: this repository's `.githooks/` and its installer, `.vscode/` tasks,
  `.gitmodules`, `.mcp.json`, nested `CLAUDE.md`/`AGENTS.md`, test runner configuration.
- Running a change "in a worktree" would have run its git hooks (the hooks path is shared): the procedure now says a
  separate clone, installed with `--ignore-scripts`.
- Computed imports in template literals and look-alike hosts (`example.com.evil…`) are flagged.

## Alternatives considered

- **Downloading existing security skills or a scanner**: the owner asked for them to be written here; an external tool
  would also be one more thing a malicious change could target.
- **A CI job that scans every pull request**: the project has no remote CI by decision, and a workflow that runs on
  pull requests is itself a classic way to leak secrets.
- **Folding security into the `review` skill**: review looks at a change of ours; an audit looks at the whole app and a
  pull request looks at someone else's intent — different questions, different procedures.

## Consequences

- The scanner finds patterns, not proof: on the whole of version 0.1.1 it raised 23 flags, every one explainable
  (developer scripts that run ffmpeg and Piper, tests that fetch from the app, edited skills). That noise is the price of
  not missing a real one; the skill says how to judge each kind.
- The first audit (backlog item 31) fills `docs/security/` and drives the hardening of this version.
- The owner enables GitHub's private vulnerability reporting in the repository's settings for `SECURITY.md`'s link to
  work.
