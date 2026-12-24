# Pull-request mode — reviewing someone else's change

The repository is public: a pull request can come from anyone. The review must not give the change a chance to run
before a person has read it — install scripts, test files and build configuration all execute on the reviewer's
computer.

## 1. Bring it in without running it

```bash
git fetch origin pull/<number>/head:pr-<number>   # GitHub PR → a local branch; nothing is checked out or run
git log --oneline main..pr-<number>                # who, how many commits, what they say
npm run security:scan -- main...pr-<number> --out <scratchpad>/pr-<number>.md
```

Do **not** `npm install`, `npm run …`, open the app or run tests from that branch yet. Read the diff with
`git diff main...pr-<number>` (or file by file with `git show pr-<number>:<path>`).

## 2. Read the scan, then the whole diff

The scan (`scripts/lib/pr-scan.mjs`) marks patterns; a person decides. For each flag, answer in the notes: _is this
needed for what the PR says it does, and is it done the project's way?_

| Flag                                                   | What to decide                                                                                                                                                                             |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| network, remote-url                                    | The app never connects to the internet. A request in app code is a finding; a link the user opens must use the checked helper.                                                             |
| code-execution, shell                                  | Only developer scripts may run programs; app code never. `shell.*` only through the existing helpers.                                                                                      |
| electron-baseline, csp, electron-guards, security-core | Any weakening is rejected unless an ADR justifies it; read the whole function changed.                                                                                                     |
| ipc-surface                                            | New capability: follows the `ipc-channel` checklist (contract both ways, roles, no paths from pages)?                                                                                      |
| install-script, dependency, lockfile-*                 | A new dependency needs a reason, a check of its publisher and name (typosquatting), and `deps-upgrade`. Install scripts are rejected unless essential.                                     |
| obfuscation, long-line, binary                         | Ask for the source; generated or encoded code is not reviewed, it is refused.                                                                                                              |
| repository-guards, ci-workflow, claude-instructions    | Changes to the privacy check, deny rules, hooks, this scanner, workflows or the instructions an AI follows are reviewed line by line and almost always rejected from outside contributors. |
| file-system, secret-or-telemetry                       | Writes only through the path guards; no secrets, no telemetry.                                                                                                                             |

Then read what the scan cannot see: logic that disables a check without naming it (a condition always true, an early
`return`), tests weakened to pass, changed fixtures that carry real-looking personal data, and documentation that tells
users to do something unsafe.

## 3. Only then, run it — isolated

If the change is acceptable on reading, run it in a **separate clone** in the scratchpad — not a `git worktree`: a
worktree shares this repository's configuration, including `core.hooksPath` (`.githooks/`), so the change's own hooks
would run on the next checkout or commit.

```bash
git clone --no-hardlinks <this repository's folder> <scratchpad>/pr-<number>
cd <scratchpad>/pr-<number> && git fetch origin pr-<number> && git checkout FETCH_HEAD
npm ci --ignore-scripts    # no install scripts — and no "prepare", so git hooks stay off in this clone
npm run verify             # with the temporary profiles the tests already use; never the real data folder
```

Delete the clone afterwards.

## 4. Verdict

Write it in the scratchpad (not in the repository) and summarize to the user in Spanish:

```markdown
## PR #<n> — <title> (<author>)

**Verdict:** accept / changes needed / reject

**Flags:** <n high, n medium> — <each one: needed and safe / finding>

**Findings:** <what is wrong, file:line, why it matters>

**Ran:** <nothing / verify in an isolated clone: result>
```

A finding in a PR is fixed by the contributor or the PR is closed; nothing of it is merged into a version branch
before the user approves.
