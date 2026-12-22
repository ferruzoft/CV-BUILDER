# ADR 0032 — The export chapter, and a video per section placed by the chapter

- **Status:** accepted
- **Date:** 2026-12-22
- **Backlog:** item 26 (version 0.1.1, branch `v0.1.1-export-manual`); decision D30 (accepted by the user 2026-12-22)
- **Changes:** ADR 0030 (where a video is shown)
- **Changed by:** ADR 0033 — narrated videos with captions; budgets 1.5 MB per video, 12 MB in all

## Context

The owner asked that the export videos show how to edit the file properties (metadata), and that the manual explain
them, batch export and _Inspect a file_ — in text, pictures and video. Chapter 6 gave batch export and _Inspect a file_
one sentence each, and `docs/manual/videos.json` allowed one video per chapter, always at its end.

## Decision

- **Chapter 6** gains a _File properties_ section (what they are; replacing the proposal; placeholders; _Reset_), numbered
  steps for batch export and a section for _Inspect a file_, each with a picture (`properties`, `inspect`, captured from
  the fixture) — in English, Spanish and Portuguese, within the 450-word budget.
- **A video is placed by the chapter itself**: a paragraph that is only a link to `../videos/<lang>-<id>.mp4` becomes a
  `video` block (`src/shared/markdown.ts`); the manual window plays it there, captioned by the link text; anywhere else
  (GitHub) it stays a link to the file. `videos.json` is gone: each translation puts its videos where its sections are,
  and the manual test checks that every linked video was recorded by the script for that chapter, in that language, and
  that no recorded video is left unused.
- Three videos in chapter 6 — exporting a PDF while giving it a title with placeholders, a batch export, inspecting the
  exported PDF — and the existing ones moved next to their sections in chapters 1 and 4. The video budget goes from 6 to
  10 MB (18 videos, 7.5 MB today; about 6 % of the installer).
- Found while capturing, fixed in the app:
  - _Inspect a file_ used the browser's own file input, which labels itself in the **system's** language ("Seleccionar
    archivo" in an English interface). A button of the app, in the interface language, now opens the same picker.
  - Its PDF rows used the format's own key names (Title, Author, Producer) while the Word rows were translated; all rows
    are in the interface language now.
- Recording: `point()` moves the target to the middle of its panel before clicking (at an edge it sat under the pinned
  _Export PDF…_ bar, which took the click), can point without clicking (a click on _Choose…_ would open the system
  dialog in the recording), and names the target when it cannot reach it.

## Found in review

- The new chooser button and the translated PDF rows had no test: the E2E now opens the picker through the button (the
  system's file chooser) and checks the row names in the interface language.
- The manual called step 3 "file properties" where the app says **File metadata**; it uses the app's name now.

## Alternatives considered

- **`videos.json` with a list per chapter and a section index**: works, but the place of a video would live away from
  the text it belongs to, and the index would break silently when a section is added.
- **Image syntax for videos** (`![…](….mp4)`): GitHub would show a broken image; a link stays useful there.

## Consequences

- Writing a chapter decides where its videos go; `manual-upkeep` says so.
- The fixture's exported PDF appears in the `inspect` picture and video: only fictitious data, like every capture.
