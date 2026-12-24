# Step 5 — Docs and commits

## Docs (only what the code cannot tell)

- **ADR** for each decision with real alternatives: copy `docs/adr/0000-template.md` to the next number.
  Include spike tables and the reason for rejected options; mark which statements were verified.
- **`docs/BACKLOG.md`**: add a **Status** line to each item delivered (done, date, what changed from the
  proposal) and mark the package done in the suggested order.
- **User manual** (`docs/manual/<en|es|pt>/`): every change users see — use the `manual-upkeep` skill (text in
  three languages, re-captured pictures, videos to re-record named in the summary).
- **`README.md`, `README.es-MX.md`, `README.pt-BR.md`**: status line, new user-facing behavior or command, and
  the _Limitations and warnings_ section when something is untested or risky — the same change in all three,
  naming buttons with the app's exact label in each language (ADR 0026).
- **`docs/COMPATIBILITY.md`**: new or changed dependencies, fonts or licenses.
- Never describe folder structure or code that the reader can open themselves.

## Commits

0. Commits go on the version branch `vX.Y.Z` or on a feature branch `vX.Y.Z-<slug>` — never on `main`. Which one,
   and how a finished feature branch is merged back, is in the `release-workflow` skill.
1. Run the `verify` skill first (full level at the end of a phase); one run covers the commits below.
2. Commit in small, layer-sized commits: `build:`, `feat(core):`, `feat(main):`, `feat(renderer):`,
   `test:`/`test(e2e):`, `docs:`. Subject in imperative mood; body explains the why when it is not obvious.
3. End every commit message with the attribution trailer the harness provides for this session.
4. A pre-commit hook runs `check:privacy` and blocks the commit if real CV data appears in versioned files.
   If it fires, replace the data with fictitious values — do not work around the hook.
5. After the last commit, `git status --short` must be empty.

Do not push or open PRs unless the user asks.
