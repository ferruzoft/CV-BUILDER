---
name: security-audit
description: Audit CV Builder's security with evidence — threat model, the Electron baseline, IPC, every file the app reads or writes (imports, exports, themes, fonts, icons), dependencies and advisories, packaging (fuses), and the repository's own guards — and write a dated report. Also reviews a pull request or branch someone else sends, WITHOUT running its code, for attempts to add network access, code execution, install scripts, obfuscation, weakened CSP or guards, or risky dependencies. Use this whenever the user asks for a "auditoría de seguridad", "security audit", "revisa este PR", "¿es seguro?", "vulnerabilidades", "npm audit", before a release, or when a branch from someone else arrives.
when_to_use: A periodic or pre-release audit; a pull request or branch from another person; a dependency advisory; a doubt about whether a file the app reads or writes can hurt the user.
---

# Security audit

CV Builder is offline, single-user and handles one person's CV: the assets are **that person's data** and **their
computer**. An audit asks, for every way something enters or leaves the app, "what could a hostile input or a hostile
change do here, and what stops it?" — and records the answer with evidence. Fixing is the `security-fix` skill's job;
this one finds and documents.

Two modes:

| Mode                  | When                                                                                                                                   | Read                                                                             |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| **Full audit**        | Periodically; before a release when imports, exports, IPC, packaging or dependencies changed since the last audit, its own fixes aside | [threat model](references/threat-model.md), [checklist](references/checklist.md) |
| **Pull-request mode** | A branch or PR from someone else (the repo is public)                                                                                  | [pull-request review](references/pr-review.md)                                   |

## Full audit

1. **Baseline**: the commit audited (`git rev-parse --short HEAD`), the Electron version, and the date. Work on the
   version branch, never on `main` (`release-workflow`).
2. **Automatic evidence** (save outputs in the session scratchpad, never in the repository):
   - `npm audit --json`; for each advisory, whether the package ships (`scripts/lib/shipped-packages.mjs`;
     `npm audit --omit=dev` reports nothing here because every library is a devDependency, ADR 0015) and whether the
     vulnerable code is reachable from the app.
   - `npm run check:privacy -- --history` (the real CV must never be in git).
   - Fuses and test hooks of a release build: `npm run dist:win` (or `electron-vite build --mode release` plus
     `electron-builder --dir`), then `node scripts/check-release.mjs`, which prints every fuse problem.
   - Packages that run scripts on install: `hasInstallScript` entries in `package-lock.json`.
   - `npm run security:scan -- <last release tag>...HEAD`: red flags added since the last release.
3. **Walk the checklist** ([references/checklist.md](references/checklist.md)): for each point, open the file it names,
   decide **pass / finding / not applicable**, and note the evidence (file and line, command output, a test that
   proves it). A point without evidence is not a pass. When a point needs an experiment (a crafted zip, a PDF with a
   script), build it in the scratchpad from the fictitious fixture — never from the real CV.
4. **Report**: copy [templates/report.md](templates/report.md) to `docs/security/audit-YYYY-MM-DD.md`, fill it, and list
   it in `docs/security/README.md`. Each finding: id (`SA-YYYYMMDD-NN`), severity, what an attacker needs, impact,
   evidence, recommendation. No real CV data, no user names or repository addresses in the report (`check:privacy`).
5. **Hand off**: findings go to the `security-fix` skill, one by one, most severe first; third-party advisories go to
   `docs/security/advisories.md` and, when an upgrade is needed, to `deps-upgrade`. Summarize to the user in Spanish:
   counts per severity, the top findings, and what you propose to fix in this version.

## Severity (how bad if exploited, given what the attacker needs)

| Severity | Meaning here                                                                                                     |
| -------- | ---------------------------------------------------------------------------------------------------------------- |
| Critical | Runs code or reads the user's files with nothing but a file they open or a page the app loads.                   |
| High     | Leaks the CV or writes outside the app's folders; or a crafted import crashes the app / corrupts the project.    |
| Medium   | Needs local access or an unusual action by the user; or a guard is weaker than it should be with no exploit yet. |
| Low      | Defence in depth, hardening, clearer errors.                                                                     |
| Info     | Observations; risks accepted and documented elsewhere (an ADR).                                                  |

## Rules

- Never run code you are reviewing before reading it; never install a pull request's dependencies with scripts
  enabled.
- Never send the CV, the repository or the report to an online scanner; the audit is local.
- Do not weaken a guard to test it on the real app data; use a temporary profile (`CV_BUILDER_USER_DATA`) and the
  fixture.
- A risk accepted on purpose (for example unsigned installers, backlog item 25) is reported as such, with its ADR,
  every time — it is the user's decision to keep it.
