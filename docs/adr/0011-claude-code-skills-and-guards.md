# ADR 0011 — Claude Code setup: one main agent, project skills, one reviewer, hooks

- **Status:** accepted
- **Date:** 2026-12-18
- **Phase:** between 3 and 4

## Context

The app is built with Claude Code, phase by phase. Phases 0–3 left a lot of hard-won knowledge (PDF
tagging, test environment variables, formatter quirks, data protection) scattered across a single long
conversation. Current guidance for Claude Code favours a single main agent that loads skills as
workflows over many specialised subagents: subagents lose context at every hand-off, cost more, and are
worth it only for independent verification, parallel throwaway work, or protecting the main context.

## Decision

- **Skills** in `.claude/skills/` hold procedures and project knowledge, loaded on demand (progressive
  disclosure: short `SKILL.md`, details in `steps/`, `references/`, `scripts/`):
  `phase-workflow` (front door), `verify`, `write-tests`, `export-pipeline`, `theme-authoring`,
  `ipc-channel`, `deps-upgrade` (manual only), `review`.
- **One subagent**, `.claude/agents/reviewer.md`: read-only, run through the `review` skill
  (`context: fork`) at the end of each phase, so the review is not anchored on the author's reasoning.
- **Hard rules are enforced, not described**: deny rules in `.claude/settings.json` (no writes to the real
  seed, `reference/`, the brief, the guards themselves; no destructive git), a `PreToolUse` hook that runs
  `check:privacy` before `git commit`, and a `Stop` hook that runs format/lint/typecheck/unit tests when
  source files changed. Native Windows has no sandbox, so these are the guards.
- `CLAUDE.md` stays short: working agreement, the privacy rule, commands, non-obvious facts.
- **No `paths:` scoping on skills.** Path-scoped skills are left out of the session's skill listing until
  a matching file is opened, so a request such as "the Navy headline is too big" could never route to
  `theme-authoring`. With eight skills the listing cost is small.
- **Routing evals** in `.claude/evals/`: real user phrases (including negatives), each run twice in a fresh
  headless session in plan mode, checking which skill is invoked first.

## Alternatives considered

- Several role subagents (developer, QA, docs) — more hand-offs and cost, and the article evidence shows
  a single loop with skills does as well or better for sequential work.
- Rules only in `CLAUDE.md` — advisory; the privacy rule needs to be impossible to break by accident.
- `skill-creator`'s description optimiser — tests one description in isolation and its runner does not
  work on Windows; routing among our own eight skills is what matters.

## Consequences

- New knowledge goes into the matching skill, not into long conversations or memory.
- The deny rules also stop Claude from editing the guards; changing them is the user's job.
- Routing evals spend real usage (a full run once exhausted the account's limit, which is why the runner
  now disallows subagents and aborts on a limit error). Run them after changing a description only.
