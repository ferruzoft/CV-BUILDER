# Step 0 — Preflight

Goal: know exactly what this phase must deliver and where it can go wrong, before writing code.

1. Read, in this order:
   - `docs/BACKLOG.md` — the item(s) of this work package: today's state, proposal, impact, and the decisions
     table (accepted recommendations are the plan; a "Status" line records what the user changed).
   - The ADRs the phase touches (`docs/adr/` — titles are descriptive) and `docs/COMPATIBILITY.md`.
2. Be on the right branch (`release-workflow` skill: the version branch, or a new `vX.Y.Z-<slug>` feature branch
   for this package — never `main`). `git status` must be clean and the branch green. If unsure, run `npm test` (fast) before starting, so later
   failures are yours, not inherited.
3. List the deliverables as checkable items and the risks as questions ("does library X preserve Y?").
   Anything that depends on unproven library or platform behavior goes to step 1 (spike).
4. Ambiguity: decide, and record the decision in an ADR. Ask the user only when something blocks progress —
   they approved the roadmap and prefer decisions documented over questions.
5. Tell the user in one or two Spanish lines what you are starting with.

Private data rules (they apply to every step): the git-ignored seed in the project root, `reference/` and the
app's data folder hold the user's personal data. Never copy any of it into versioned files — not even part of a
company name in a comment, a test title or a skill. Tests use `fixtures/cv-fixture.json` (fictitious).
`npm run check:privacy` scans versioned files against the real data, including the distinctive words of
employer and institution names; other fragments (part of an issuer, a person's first name) can still slip
through, so the rule is yours to keep.
