# Step 5 — Docs and commits

## Docs (only what the code cannot tell)

- **ADR** for each decision with real alternatives: copy `docs/adr/0000-template.md` to the next number.
  Include spike tables and the reason for rejected options; mark which statements were verified.
- **`docs/PLAN.md`**: set the phase row to `✅ done` and add a "Notes per phase" bullet for anything that moved
  between phases or changed scope.
- **`README.md`**: status line and any new user-facing behavior or command.
- **`docs/COMPATIBILITY.md`**: new or changed dependencies, fonts or licenses.
- Never describe folder structure or code that the reader can open themselves.

## Commits

1. Run the `verify` skill first (full level at the end of a phase).
2. Commit in small, layer-sized commits: `build:`, `feat(core):`, `feat(main):`, `feat(renderer):`,
   `test:`/`test(e2e):`, `docs:`. Subject in imperative mood; body explains the why when it is not obvious.
3. End every commit message with the attribution trailer the harness provides for this session.
4. A pre-commit hook runs `check:privacy` and blocks the commit if real seed data appears in versioned files.
   If it fires, replace the data with fictitious values — do not work around the hook.
5. After the last commit, `git status --short` must be empty.

Do not push or open PRs unless the user asks.
