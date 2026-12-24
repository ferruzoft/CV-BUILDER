# Security

How CV Builder looks after the safety of the person who uses it and of the people who receive their CV. The app is
offline: it never connects to the internet, has no account and sends nothing anywhere.

- **Baseline** — ADR 0005 (Electron security), ADR 0025 (which window may ask for what), ADR 0034 (this process).
- **Audits** — made with the `security-audit` skill (`.claude/skills/security-audit/`): a threat model, a checklist
  with evidence and a dated report. Findings are fixed with the `security-fix` skill, each with a test that failed
  first.
- **Pull requests from other people** — read before anything of them runs: `npm run security:scan -- main...<branch>`
  lists red flags (network access, code execution, weaker guards, install scripts, new dependencies, hidden code), then a
  person reads the whole change (`.claude/skills/security-audit/references/pr-review.md`).
- **Third-party advisories** — triaged in [advisories.md](advisories.md).
- **Reporting a problem** — [SECURITY.md](../../SECURITY.md).

## Audit reports

| Date       | Version         | Report                                         |
| ---------- | --------------- | ---------------------------------------------- |
| 2026-12-23 | 0.1.2 (in work) | [audit-2026-12-23.md](audit-2026-12-23.md)     |
| 2026-12-23 | 0.1.2 (in work) | [audit-2026-12-23-b.md](audit-2026-12-23-b.md) |
| 2026-12-24 | 0.1.3 (in work) | [audit-2026-12-24.md](audit-2026-12-24.md)     |
