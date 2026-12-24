# Security audit — YYYY-MM-DD

- **Commit:** `<short hash>` on `<branch>` · **Version:** <x.y.z> · **Electron:** <version>
- **Auditor:** <who> · **Mode:** full audit
- **Method:** `security-audit` skill (threat model and checklist A–F); evidence kept in the session scratchpad.

## Summary

| Severity | Open | Fixed | Accepted (ADR) |
| -------- | ---- | ----- | -------------- |
| Critical |      |       |                |
| High     |      |       |                |
| Medium   |      |       |                |
| Low      |      |       |                |

<Two or three sentences: the overall state and the most important finding.>

## Findings

### SA-YYYYMMDD-01 — <short title>

- **Severity:** <critical / high / medium / low / info> · **Checklist:** <C3> · **Status:** open
- **Attacker needs:** <a file the user imports / a PR / local access…>
- **Impact:** <what happens>
- **Evidence:** <file:line, command and output, or the test that shows it>
- **Recommendation:** <what to change; the test that would fail today>

## Checklist results

| Point | Result | Evidence |
| ----- | ------ | -------- |
| A1    | pass   | <…>      |

## Dependencies

`npm audit`: <n> advisories (<n> in shipped packages). Details and decisions: [advisories.md](advisories.md).

## Accepted risks

<Each risk kept on purpose, with its ADR.>
