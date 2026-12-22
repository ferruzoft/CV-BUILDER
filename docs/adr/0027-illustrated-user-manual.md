# ADR 0027 — The illustrated user manual

- **Status:** accepted
- **Date:** 2026-12-20
- **Backlog:** item 18 (work package 12); decisions D18–D21

## Context

The owner asked for a user manual in the app's three languages, step by step, with screenshots that point at
the action (arrows, coloured frames) and videos; short, engaging, opened in its own window from a button on the
start screen; kept current by a skill; light for the app and for GitHub. Until now the user guide was English
text (`docs/USER_GUIDE.md`) outside the app.

## Spike (2026-12-20)

| Question                                                    | Result                                                                              |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Can Playwright record the Electron app?                     | Yes (`_electron.launch({ recordVideo })`): 20 s at 1280 × 800 ≈ 3.6 MB (WebM, VP8). |
| WebP without a new tool?                                    | Chromium's canvas encodes it: a full window 75 KB at quality 0.8 (PNG: 129 KB).     |
| A visible pointer in videos, frames and arrows in pictures? | A fixed overlay injected for the recording / the shot, removed afterwards; works.   |

## Decision

- **One guide (D21)**: nine chapters per language in `docs/manual/<en|es|pt>/` (first steps, editor, preview,
  variants, themes, export, settings and data, privacy, glossary), each a sentence on what the reader gets, a few
  numbered steps matching the numbers in its pictures, 120–260 words. `docs/USER_GUIDE.md` is gone; the READMEs link
  the manual in their language. GitHub shows the same Markdown.
- **Pictures are generated (D18, D19)**: `scripts/manual/shots.mjs` says, per picture, how to reach the screen and
  which `data-testid`s to frame (numbered, in reading order) or point at; `npm run manual:shots` runs the built app
  with a temporary profile, the fictitious fixture imported through the real button, the CV in the reader's language,
  a 1280 × 800 window at scale 1, light appearance, and writes WebP (0.8). Targets are scrolled into view last-first
  and measured through every clipping panel: a target that is not visible fails the run instead of being framed
  wrongly (both happened during development). 14 pictures, ≈ 0.95 MB per language.
- **Videos (D20)** — _superseded by ADR 0030 (2026-12-22): the videos are now MP4, versioned and played inside the
  manual window; the release upload and `baseUrl` below no longer apply._ Three flows (first steps, comparing
  variants, exporting a PDF), ≈ 2.5 MB each, recorded by
  `npm run manual:videos` into `release/manual/` (git-ignored) with a drawn pointer and click marks; published as
  assets of a GitHub release by the user. `docs/manual/videos.json` lists them; the app shows a video button only
  once `baseUrl` points at that release, so the manual stays complete offline.
- **In the app**: _User manual_ on Home and on the welcome screen, and Help → User Manual (F1), open one manual
  window (reused; same security baseline as the others, role `manual`, a three-function bridge: what to show, a
  change of page, https links to the browser) in the interface language. The chapters and pictures are bundled at
  build time (`import.meta.glob`), so it works offline; a chapter list, search (accent-insensitive), language
  switch, previous/next.
- **Rendering without HTML**: a ~100-line Markdown subset parser (`src/shared/markdown.ts`: headings, paragraphs,
  lists, notes, images, strong, emphasis, code, links) builds a tree the app renders as React elements; markup in a
  page stays text. Links go only to chapters or `https://`.
- **Kept honest** (`tests/unit/manual.test.ts`, in `verify`): same chapters, structure, lists and pictures in every
  language; every bold text a real label of the app in that language (locale strings with placeholders as
  wildcards, the native menu, `A → B` paths); every picture exists, is shown, has alt text and a capture entry for
  its chapter; ≤ 200 KB per picture, ≤ 1.5 MB per language, ≤ 450 words per chapter; links resolve; videos name real
  chapters. Mutations (an invented label, an extra bullet in one language, an orphan picture) make it fail.
- **Kept current**: the `manual-upkeep` skill (find affected chapters through test ids, write three languages,
  re-capture and look at the pictures, name videos to re-record), referenced from `phase-workflow`, `review` and
  CLAUDE.md.

## Found in review

- The Spanish and Portuguese pictures showed the English CV outside the editor (only the editor's content language
  was switched), and the offer picture matched a Portuguese offer against an English CV: the capture now sets the
  variant's language too.
- The manual and preview windows kept the application menu, whose accelerators (Ctrl+Z…) are delivered to the
  main window: typing Ctrl+Z in the manual's search box undid the last CV edit. Both windows now have no menu. An
  E2E could not reproduce it — Playwright's keys reach the page directly, never the native menu — so this rests on
  the code (`removeMenu()`), not on a test.
- Lint and type errors in the scripts, the variant field named "target role" instead of the app's "target position",
  a Portuguese sentence that said the opposite, an emoji read aloud, and an unknown `--only` id that captured nothing
  without failing.

## Alternatives considered

- **Hand-made screenshots**: unreviewable for privacy (the check reads text, not pictures) and stale at the first
  UI change.
- **A Markdown library** (marked, markdown-it): more syntax than the manual needs, and its HTML output would need
  sanitizing under the CSP; the subset parser emits no HTML at all.
- **Videos in git or in the installer**: tens of MB that every clone or install pays for (D20).
- **Opening GitHub's rendering in the browser**: needs a published repository and a network.

## Consequences

- Each user-facing change costs a paragraph in three languages and, if a screen changed, a re-capture.
- Pictures show the light appearance only; dark-mode readers see light screenshots.
- The installer grows by ≈ 3 MB (the pictures of three languages).
