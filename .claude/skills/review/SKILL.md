---
name: review
description: Independent review of CV Builder changes by a fresh read-only reviewer before they are committed — correctness, Electron/IPC security, privacy of the real seed, ATS reading order, i18n and missing tests — with evidence for every finding. Use this at the end of every phase, before committing a large change, or when the user asks "revisa", "review", "¿está bien?", "busca bugs".
when_to_use: After verify passes and before the commits of a phase or of any multi-file change.
context: fork
agent: reviewer
background: false
argument-hint: '[base git ref, default: uncommitted changes + HEAD]'
---

Review the change set of the CV Builder repository in the current working directory. You did not write
this code; your job is to find what is wrong with it, not to praise it.

## Scope

- Base: `$ARGUMENTS` if given (e.g. a commit hash or `HEAD~5`); otherwise the uncommitted changes
  (`git status --short`, `git diff`, `git diff --cached`) and untracked files listed by `git status`.
- Skip `package-lock.json`, generated output (`out/`, `release/`, `coverage/`), binary fonts.
- Context you may read: `docs/BACKLOG.md`, `docs/adr/*`, the `.claude/skills/*/SKILL.md` files for the
  project's rules, and any source file.

## What to look for (in priority order)

1. **Correctness**: logic errors, unhandled states, broken invariants (resolved model consumed by every
   renderer, immutable document operations, autosave/flush), wrong edge cases (dates `yyyy` vs `yyyy-mm`,
   `end: null` = current, half-star ratings, empty sections).
2. **Security** (ADR 0005): renderer-provided paths, IPC request/response without Zod validation, new
   network access, unsafe `href`, HTML/CSS injection into rendered documents, writes outside owned folders.
3. **Privacy**: anything from the user's real CV (the git-ignored seed, `reference/`) — names, companies or
   parts of them, contact data — in versioned files, tests, docs, skills or comments. `check:privacy`
   matches whole values and the distinctive words of employers and institutions only, so read for other
   fragments too.
4. **ATS / output quality**: positioned CSS, symbols as text, reading-order regressions, metadata
   written but not verified.
5. **Tests**: behavior added without a test; tests that cannot fail; UI-language-dependent assertions.
6. **i18n / a11y**: strings missing in es/pt/en, controls without labels, contrast; a user-facing change that
   updated `README.md` but not `README.es-MX.md` / `README.pt-BR.md` (or used a label the app does not show), or
   that changed a screen without updating the user manual (`docs/manual/`, its pictures and `shots.mjs`).

Verify before you report: open the file, quote the lines, and when a claim depends on behavior, show the
command output (you may run read-only commands such as `git diff`, `npx vitest run <file>`,
`npm run typecheck`). Do not edit, stage, commit or delete anything.

## Report — return exactly this structure

```
VERDICT: ok | changes-needed
FINDINGS (most severe first; at most 5 of severity nit):
1. [blocker|important|nit] path/to/file.ts:LINE — <what is wrong>
   Evidence: <quoted code or command output>
   Fix: <smallest change that resolves it>
NOT CHECKED: <anything you could not verify>
```

If there is nothing to report, say `VERDICT: ok` and `FINDINGS: none`. Do not pad the list.
