---
name: security-fix
description: Fix CV Builder security findings from a `security-audit` report (or any reported vulnerability) the safe way — a test that fails first, the smallest fix in the right layer, verification, independent review, an ADR when it is a decision — and triage third-party advisories (npm audit) into a documented `deps-upgrade` plan. Use this whenever the user says "corrige los hallazgos", "aplica las recomendaciones de seguridad", "fix the vulnerability", "SA-…", or asks to act on an audit, an advisory or a security report.
when_to_use: After a security audit; when an advisory affects a dependency; when someone reports a vulnerability.
---

# Fixing security findings

A security fix is only done when a test proves the hole was there and is now closed — otherwise the next refactor
reopens it silently. Work inside a work package (`phase-workflow`) on a feature branch of the open version
(`release-workflow`); load the domain skill of the area you touch (`ipc-channel`, `export-pipeline`,
`theme-authoring`, `write-tests`).

## One finding

1. **Read it in the report** (`docs/security/audit-*.md`): severity, what the attacker needs, evidence. Most severe
   first; criticals before anything else in the version.
2. **Reproduce with a test that fails today.** Build the hostile input from the fictitious fixture
   (`fixtures/cv-fixture.json`) inside the test: a zip with `../` entries, a 10 000-entry zip, a JSON of the wrong shape,
   a theme whose CSS loads `https://`, an SVG with `<script>`, an export that would carry a `javascript:` link. Unit tests
   for pure code (`src/core`, main modules on temp folders); E2E when the path goes through the app (a rejected import
   must show its message). Run it and watch it fail for the reason in the finding.
3. **Fix at the boundary that owns the input**, the smallest change that closes it for every caller: validation where
   the file is read (main), escaping where text becomes markup (core render), a limit in the IPC contract. Prefer
   rejecting with a clear message to "cleaning" hostile input silently. Messages the user sees: in the three interface
   languages, saying what is wrong with the file and what to do — never a stack trace or an absolute path.
4. **Verify** (`verify` skill): the new test passes, `npm run verify` is green; for packaging or Electron changes, the
   packaged E2E as well.
5. **Review** (`review` skill), naming the finding so the reviewer checks the fix cannot be bypassed (another importer,
   an encoding, a case difference, a symlink, a second IPC channel to the same thing).
6. **Record**: in the audit report, set the finding's status to _fixed_ with the commit; an ADR when the fix is a
   decision (a new limit, a format no longer accepted, a risk accepted instead of fixed). Commit messages say what was
   closed (`fix(security): …`), never how to exploit it if the release is not out yet.

## A third-party advisory

1. **Triage** (no upgrade yet): package, versions affected, advisory id; does the package **ship** in the app
   (`scripts/lib/shipped-packages.mjs` lists what ships) or only build and test it? Is the vulnerable function
   **reachable** from our code (grep its use)? What fixed version exists?
2. **Record** it in `docs/security/advisories.md` (one row per advisory: date, package, severity, ships?, reachable?,
   decision, version that fixes it).
3. **Decide**:
   - Ships and reachable → upgrade in this version, following `.claude/skills/deps-upgrade/SKILL.md` (open the file:
     only the user can invoke that skill): research the fixed version and its peer ranges, `npm run notices`,
     `check:compat`, full verify.
   - Dev-only or unreachable → upgrade when convenient (`deps-upgrade`), or accept with the reason in the table.
   - No fix exists → mitigate in our code (avoid the vulnerable call, add a limit) and record it.
4. `npm audit fix --force` is never run: it changes majors without the compatibility research `deps-upgrade` requires.

## A vulnerability reported by someone

Thank them, confirm privately (GitHub's private vulnerability report, `SECURITY.md`), fix as above without publishing
details first, and credit the reporter in the release notes if they agree.
