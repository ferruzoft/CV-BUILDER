# ADR 0017 — MIT licence, third-party notices, and what publishing the repository requires

- **Status:** accepted
- **Date:** 2026-12-19
- **Backlog:** item 13 (work package 2); decisions D11–D13

## Context

The package said `"license": "UNLICENSED"` and there was no `LICENSE`, so nobody could reuse the code. The
owner wants an open-source licence. Everything the app ships was checked: npm packages under MIT, Apache-2.0
(pdf.js), MIT OR GPL-3.0 (jszip), MIT AND Zlib (pako), 0BSD (tslib); fonts under SIL OFL 1.1; Electron MIT
with Chromium's notices. Nothing forces a copyleft licence on the project.

Publishing has two privacy problems of its own: every commit carries the author's personal e-mail, and one
word of a real company name sits in an old version of a skill file (ADR 0016; `check:privacy -- --history`
reports it). The commit with it is already on the GitHub remote.

## Decision

- **MIT** (D11), held by **"CV Builder contributors"** (D12): a licence line with the owner's real name would
  be exactly the personal data the privacy rule keeps out of the repository.
- **`THIRD_PARTY_NOTICES.md`** is generated (`npm run notices`) from what really ships — the dependency
  closure of the imports in `src/` (`scripts/lib/shipped-packages.mjs`, shared with `check:compat`),
  without optional and type-only packages — plus the fonts and Electron. `npm run check:notices` is part of
  `verify`, so a dependency change cannot leave it stale.
- **Licence rule**: `check:compat` fails when a shipped package's licence is outside a permissive allow-list
  (an `OR` needs one allowed side, an `AND` all of them).
- **In the app**: `LICENSE` and the notices are `extraResources` (`legal/`); Settings → About states the
  licence and shows both texts, read by main through a new IPC call (`getLegal`, no path from the renderer).
- **Publishing is the owner's action** (D13). Recommended: publish a **new repository from one squashed
  commit** instead of the current history, which removes both the e-mail and the old fragment at once:

  1. GitHub → Settings → Emails: copy the no-reply address; `git config user.email "<no-reply address>"`.
  2. If the current remote is public, make it private first (GitHub → Settings → General → Danger zone).
  3. `git checkout --orphan public-main` (keeps today's files, no history), then
     `git commit -m "Initial public release"`.
  4. Check that branch alone: `git clone --single-branch --branch public-main . ../cv-builder-public`, then in
     that folder:
     - `git log --format="%an <%ae> / %cn <%ce>"` → one commit, author and committer with the no-reply
       address (the privacy scan reads file contents and messages, not commit identities);
     - `npm run check:privacy -- --history` → OK, and the line must name a source ("scanned against app
       data"): on a machine without the private data it only warns, which proves nothing.
  5. Create the new public repository and push only that branch: `git push <new-remote> public-main:main`.

  Rewriting the existing history instead (`git filter-repo` with a mailmap and a replace-text file kept outside
  the repository) also works, but needs a force push, which Claude's rules forbid, and every clone must be
  replaced.

## Alternatives considered

- **Apache-2.0**: explicit patent grant and NOTICE handling; more ceremony than a one-person app needs.
- **GPL-3.0**: would force derivatives open; discourages reuse, which is the point of publishing.
- **Copyright in the owner's name**: conventional, but the name is private data under this project's rule.
- **A licence checker package** (`license-checker` and the like): another dev dependency for what 60 lines on
  top of the lockfile already do, with the same notion of "what ships" as the audit.

## Consequences

- After any dependency change, run `npm run notices` and commit the file (CLAUDE.md, `deps-upgrade` skill).
- The installed app carries `LICENSE.txt` and the notices; Electron adds `LICENSES.chromium.html` itself.
- Until the owner publishes as above, the existing remote keeps the old fragment and the personal e-mail.
