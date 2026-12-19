---
name: phase-workflow
description: Deliver a CV Builder backlog work package or any multi-file feature end to end — preflight, spike the risky parts, implement core → main → renderer, tests, verify, independent review, docs, small commits and a summary in Spanish. Use this whenever the user says "sigue con el siguiente paquete", "sigue con la Fase N", "continúa", "implementa…" or asks for something listed in docs/BACKLOG.md, even if they never say "phase". Load it first — before exploring, planning or delegating — so the plan follows these steps.
when_to_use: Multi-file features, backlog items or packages (docs/BACKLOG.md), or work that ends in commits. Not for one-line fixes or questions.
---

# Phase workflow

A phase is only done when it is verified, reviewed by someone other than its author, documented and
committed — and the user has a short summary to decide on the next one. This file is the map; each step
lives in its own file so you load only what you need. Read a step file when you reach that step.

| #   | Step                                                  | Done when                                                      |
| --- | ----------------------------------------------------- | -------------------------------------------------------------- |
| 0   | [Preflight](steps/00-preflight.md)                    | Scope, risks and the plan for this phase are clear             |
| 1   | [Spike risky parts](steps/01-spike.md)                | Every unproven library behavior was measured, result noted     |
| 2   | [Implement](steps/02-implement.md)                    | Code in place, layer by layer, with tests next to it           |
| 3   | Verify — use the `verify` skill                       | `npm run verify` green; full level (packaged E2E) at phase end |
| 4   | Review — use the `review` skill                       | Forked reviewer's findings triaged; fixes re-verified          |
| 5   | [Docs and commits](steps/05-docs-commit.md)           | ADR/BACKLOG/README updated; small commits; `git status` clean  |
| 6   | [Summary for the user](templates/phase-summary-es.md) | Spanish summary sent; stop and wait for approval of next phase |

During step 2, load the domain skill for each area the phase touches (`theme-authoring`,
`export-pipeline`, `ipc-channel`, `write-tests`) before editing it. If a phase needs a new or upgraded dependency, read
`.claude/skills/deps-upgrade/SKILL.md` and follow it.

Keep the user informed with one-line progress notes in Spanish between big steps; findings that change
the plan (a failing spike, a privacy issue, a real bug) are worth saying as soon as you find them.
