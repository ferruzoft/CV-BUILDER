# ADR 0016 — Private data comes from the app's project; the app discovers no seed file

- **Status:** accepted
- **Date:** 2026-12-19
- **Backlog:** items 4 and 5 (work package 1)

## Context

The privacy guard (`check:privacy`, ADR 0004) took the real values from the git-ignored seed in the project
root, and the app offered that file on the welcome screen when it found it. The owner wants the repository's
Markdown, skills and agents free of the seed file's name, and the seed may be deleted once the CV lives in
the app. Without a seed the guard would have checked nothing, silently.

The owner first proposed keeping a modified replica of the seed in `fixtures/` for the hook. A replica holds
invented values, so it cannot reveal the real ones in a file — but it can prove the scanner works.

## Decision

- **Source of the real values**: the app's own project (`<userData>/data/cv.json`), plus
  `CV_BUILDER_PRIVATE_DATA` and the legacy seed while it exists. The project is outside the repository and
  always current. Claude may neither read nor edit that folder (deny rules).
- **Self-test**: the fictitious fixture goes through the same extraction and search on every run and must be
  found in itself; otherwise the commit is blocked. With no private data on a machine, the check warns.
- **History**: `check:privacy -- --history` scans every file version and commit message before publishing.
- **Fragments — pending**: prepared as a patch for the owner (the script is protected from Claude's edits);
  until it is applied, `check:privacy` matches whole values only. With it, employer and institution names also
  match by their distinctive words, as whole words, without qualifiers and without generic words. Found because one word of a
  company name sat in a skill file since the skills were created; whole-value matching missed it.
- **No seed discovery**: the app no longer looks for a seed file in the data folder or the project root. Users
  import with the open dialog. `CV_BUILDER_E2E_IMPORT` (renamed from the old seed variable) offers a file on
  the welcome screen for tests and automation; the variable that disabled discovery is gone.
- **The fixture already mirrors the seed's shape** (every key and field kind, checked by comparing key sets and
  counts only); it has fewer items on purpose, so it stays unchanged.
- `docs/PLAN.md` and the original brief are gone; `docs/BACKLOG.md` holds the plan.

## Alternatives considered

- **Fixture replica as the list of values to search**: finds nothing real, and flags itself.
- **Versioned hashes of the real values**: names, e-mails and phones are guessable; anyone could confirm the
  owner's identity by hashing candidates.
- **Keeping seed discovery under another name**: a special file name the user must know, for a need the
  import dialog already covers.

## Consequences

- The guard keeps working after the seed is deleted, and follows edits made in the app.
- The leaked fragment remains in the git history (and on the remote); the history scan reports it once the fragment patch is applied. Rewriting
  or squashing that history before publishing is the owner's decision (backlog item 13, D13).
- Once the fragment patch is applied, fragment matching can produce false positives with a new generic word; the fix is adding it to the list of
  generic words in the script (owner-edited file).
