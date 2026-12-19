# Step 0 — Preflight

Goal: know exactly what this phase must deliver and where it can go wrong, before writing code.

1. Read, in this order:
   - `docs/PLAN.md` — the row and the "Notes per phase" (scope moved between phases lives there).
   - The brief's section for the phase: `PROMPT_Claude_Code_CV_Builder_Electron.md` (git-ignored, local only),
     sections 11 (phases) and 12 (acceptance criteria), plus the topical section (e.g. §6 themes, §8 metadata).
   - The ADRs the phase touches (`docs/adr/` — titles are descriptive) and `docs/COMPATIBILITY.md`.
2. `git status` must be clean and `main` green. If unsure, run `npm test` (fast) before starting, so later
   failures are yours, not inherited.
3. List the deliverables as checkable items and the risks as questions ("does library X preserve Y?").
   Anything that depends on unproven library or platform behavior goes to step 1 (spike).
4. Ambiguity: decide, and record the decision in an ADR. Ask the user only when something blocks progress —
   they approved the roadmap and prefer decisions documented over questions.
5. Tell the user in one or two Spanish lines what you are starting with.

Reference data rules (they apply to every step): the real seed `cv-seed.json` and `reference/` hold the
user's personal data. Read them when a step needs them (e.g. visual validation), never copy their content
into versioned files — not even a company name in a comment or a test title. Tests use
`fixtures/cv-fixture.json` (fictitious). `npm run check:privacy` scans versioned files against the seed.
