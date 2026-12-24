---
name: release-workflow
description: Versions and branches of CV Builder — every change goes on a version branch vX.Y.Z (never on main), larger pieces on vX.Y.Z-<slug> branches merged into it first; the version branch reaches main only after the user approves, then the tag, the Windows build and the GitHub release with notes in three languages. Use this before the first edit of any work, to be on the right branch, and whenever the user talks about a version, a branch, a merge or publishing ("versión", "rama", "subir a main", "etiqueta", "notas", "publicar").
when_to_use: Starting any change (pick or create the branch); finishing a feature branch; closing a version; writing release notes; building and publishing a release.
---

# Versions, branches and releases

The user approves what reaches `main`. Work happens on a **version branch** named exactly like the version
(`v0.1.1`); larger or risky pieces get a **feature branch** of that version, finished and merged into the version
branch first. When the whole version is approved, it is merged into `main`, tagged and published with notes in
three languages. `main` only ever receives merges of approved versions.

| Thing           | Name                                     | Example                   |
| --------------- | ---------------------------------------- | ------------------------- |
| Version         | `X.Y.Z` (SemVer) in `package.json`       | `0.1.1`                   |
| Version branch  | `vX.Y.Z`, from `main`                    | `v0.1.1`                  |
| Feature branch  | `vX.Y.Z-<slug>`, from the version branch | `v0.1.1-mp4-videos`       |
| Tag and release | `vX.Y.Z`, on `main` after the merge      | `v0.1.1`                  |
| Release notes   | `docs/releases/vX.Y.Z.md` (versioned)    | `docs/releases/v0.1.1.md` |

Why these names: git cannot hold a branch `v0.1.1` and a branch `v0.1.1/foo` at once (one is a file, the other
needs a folder of the same name), so feature branches use a hyphen. A branch and a tag with the same name make
`v0.1.1` ambiguous to git, so the version branch is deleted once merged, before the tag is created. The first
release was tagged `0.1.0` (no `v`); from `v0.1.1` on, tags carry the `v`.

## 1. Before any edit: be on the right branch

```bash
git branch --show-current     # never main
git status --short            # clean, or only this work's changes
```

- **On `main`?** Stop. Switch to the open version branch (`git branch --list 'v*'`) or start one (step 2).
- **SemVer**: bug fixes only → patch (`0.1.1`); new features, compatible → minor (`0.2.0`); a change that breaks
  existing projects, files or habits → major. When unsure which version a request belongs to, ask.
- Small, single-topic changes (a doc fix, a skill) may be committed straight to the version branch. A backlog work
  package, anything risky, or anything the user may want to drop on its own gets a feature branch (step 3).
- The `phase-workflow` skill still governs how each work package is built, verified, reviewed and summarized;
  this skill only adds where the commits go and how they reach `main`.

## 2. Start a version

```bash
git switch main && git pull --ff-only        # only if the user works with the remote; otherwise skip the pull
git switch -c vX.Y.Z
npm version X.Y.Z --no-git-tag-version       # package.json + package-lock.json, no tag yet
git commit -am "build: start version X.Y.Z"
```

Never write the repository's address in a versioned file (notes, docs, code): it contains the owner's user name,
which `check:privacy` treats as private data. Links to the repository's pages are relative (`../../releases/latest`).

## 3. A feature branch

```bash
git switch vX.Y.Z && git switch -c vX.Y.Z-<slug>
# … the work package, per phase-workflow: commits, verify, review …
npm run verify                                      # green before merging back
git switch vX.Y.Z
git merge --no-ff vX.Y.Z-<slug> -m "merge: <feature> into vX.Y.Z"
git branch -d vX.Y.Z-<slug>
```

- Finish it before merging: verified, reviewed, documented, `git status` clean, the user's summary sent. A feature
  the user did not approve stays unmerged (or is deleted with their OK) — it never blocks the rest of the version.
- `--no-ff` keeps each feature visible as one merge in the history of the version.
- Two features touching the same files: merge the first, then `git merge vX.Y.Z` into the second before finishing
  it, so conflicts are solved on the feature branch, not on the version branch.

## 4. Close the version (needs the user's approval)

0. Security: `npm run security:scan -- <last tag>...vX.Y.Z` and explain every flag (`security-audit` skill); compare
   `npm audit` with `docs/security/advisories.md` (new advisories, fixes that now exist); a full audit when imports,
   exports, IPC, packaging or dependencies changed since the last one in `docs/security/`, its own fixes aside.
1. On the version branch: `npm run verify` and the packaged E2E (`verify` skill, full level), then
   `npm run dist:win` (it ends with `check-release`: inspector fuse and test hooks off — never publish a build that
   skipped it), a silent install, smoke test and uninstall of the x64 installer, the portable opened once
   (`docs/PACKAGING.md`), `npm run check:update` (an update keeps the person's data) and, with Docker running,
   `npm run check:linux`.
2. Write the release notes (step 5) and commit them on the version branch.
3. Send the user, in Spanish: what the version contains, the evidence, the notes file, and the question
   "¿Apruebas fusionar vX.Y.Z en main y publicarla?". **Wait for an explicit yes.**
4. Then:

   ```bash
   git switch main
   git merge --no-ff vX.Y.Z -m "release: vX.Y.Z"
   npm run verify                       # main must be green after the merge
   git branch -d vX.Y.Z                 # before the tag: a branch and a tag must not share a name
   git tag -a vX.Y.Z -m "CV Builder X.Y.Z"
   ```

5. Push (`git push origin main vX.Y.Z`, and `git push origin --delete vX.Y.Z` if the branch was pushed) only when
   the user asks; never `--force`. Before any push, run `npm run check:privacy -- --history` and tell the user
   what it reports — pushing publishes the whole history.
6. Build from the tagged commit (`npm run dist:win`, then `npm run check:linux -- --packages`), write `SHA256SUMS.txt`
   next to the files, and give the user the list to attach (the three Windows installers, the `.deb`, the `.rpm` and
   `SHA256SUMS.txt`; the manual's videos ship inside the app, ADR 0030) and the notes to paste.

## 5. Release notes in three languages

GitHub shows one description per release, so the notes are one Markdown file with three sections — English,
Español, Português — following [templates/release-notes.md](templates/release-notes.md), saved as
`docs/releases/vX.Y.Z.md` (versioned: the history of versions stays in the repository).

- Collect the changes from `git log --no-merges main..vX.Y.Z` and the BACKLOG items marked done for this version;
  describe what **users** notice, grouped as New, Improved, Fixed, then Known issues. Internal refactors and tests
  appear only when they change something users can rely on.
- Spanish is Mexican Spanish, Portuguese is Brazilian (as in the READMEs); name buttons and menus exactly as the
  app shows them in that language (`src/renderer/src/i18n/locales/<lang>.json`, `MENU_LABELS` in
  `src/main/menu.ts`).
- Always include the download line (which file to pick), the unsigned-installer warning while there is no code
  signing (SmartScreen: _More info → Run anyway_), and what was not tested.
- The notes are versioned: no user name, repository address, e-mail or any real CV data; links to the repository
  are relative or omitted. `check:privacy` runs on the commit.

## Rules

- Never commit on `main`; never rebase or force-push a branch someone else may have; never delete an unmerged
  branch without the user's OK.
- The commit trailer and the privacy rules of `CLAUDE.md` apply on every branch.
- After a release, the next work starts on a new version branch from the updated `main`.
