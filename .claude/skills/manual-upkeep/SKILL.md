---
name: manual-upkeep
description: Keep CV Builder's illustrated user manual (docs/manual/<en|es|pt>/, opened in the app with Help → User Manual) true to the app — text in three languages, generated screenshots with frames and arrows, the videos list. Use this whenever a change touches anything a user sees (a screen, a button label, a step, a new feature or setting), before the docs step of every work package, or when the user mentions the manual, "manual de usuario", capturas, screenshots, videos or the guide being out of date.
when_to_use: UI or label change; new user-facing feature; a manual test failing (labels, pictures, budget); regenerating screenshots or videos.
---

# Keeping the user manual current

The manual is the user guide (ADR 0027, D21): nine short chapters per language in `docs/manual/<lang>/`,
pictures in `docs/manual/images/<lang>/`, the same pages inside the app. `tests/unit/manual.test.ts` (in
`npm run verify`) fails when a chapter drifts between languages, when bold text is not a real label of the app, when
a picture is missing, orphaned or has no capture, when a chapter grows past 450 words or a language past 1.5 MB.

## When something users see changed

1. **Find the chapters.** `grep` the changed `data-testid`s and labels in `scripts/manual/shots.mjs` (which
   pictures show them) and in `docs/manual/en/*.md` (which steps name them). A new feature goes in the chapter of
   its screen; add a chapter only for a new screen, in all three languages and in each `README.md` index.
2. **Write the change three times** — English, Mexican Spanish ("agregar", "ícono", "computadora"), Brazilian
   Portuguese ("aplicativo", "arquivo", "você"). Same headings, same lists, same pictures in each.
   - **Bold is only for the app's labels**, copied from `src/renderer/src/i18n/locales/<lang>.json` or the native
     menu (`MENU_LABELS` in `src/main/menu.ts`), menus as `**Help → Tutorial**`. Emphasis is `_italic_`.
   - Keep it short: what the reader gets, then 3–6 numbered steps that match the numbers in the picture.
   - Links: only to other chapters (`04-variants.md`) or `https://` pages;
     add a new address to `src/shared/manual-links.ts` too (the window opens no other).
3. **Pictures.** Edit or add the entry in `scripts/manual/shots.mjs` (how to reach the screen, what to frame or
   point at, by `data-testid`; frames are numbered in the order listed, so list them top to bottom). Then:
   ```bash
   npm run build
   npm run manual:shots -- --only <id>[,<id>…]     # all three languages; add --lang es for one
   ```
   Not sure which ones changed? Capture all to the scratchpad (`--out <dir>`, one process per `--lang`) and compare;
   replace only those.
   **Look at every regenerated picture** with the Read tool: frames on the right element, numbers matching the text,
   nothing cut off. The script fails rather than frame something hidden.
4. **Videos** (`VIDEOS` in `shots.mjs`; ADR 0030, 0032, 0033): a chapter shows a video where it has a paragraph that is
   only a link to it — `[Video: what it shows](../videos/<lang>-<id>.mp4)`, in each language, under its section.
   - **Narration**: each video's `lines` say every step in en/es/pt (Mexican Spanish, Brazilian Portuguese, the app's
     labels); its script calls `say(key)` before `point()`. A changed flow usually needs changed lines — the manual
     test fails until the captions say exactly the lines written.
   - A step that must not click (a file chooser would open the system dialog) uses `point(target, { click: false })`.
   - **Tools** (developer only): ffmpeg (PATH or `FFMPEG`) and Piper — a Python with `piper-tts`
     (`python -m venv .piper && .piper\Scripts\pip install piper-tts`) in `PIPER_PYTHON`, and the three voices of
     `scripts/manual/voices.mjs` downloaded into `PIPER_VOICES`
     (`<python> -m piper_tts.download_voices --download-dir <folder> en_US-ljspeech-medium es_MX-claude-high pt_BR-faber-medium`).
     Keep both outside the repository.
   - Re-record: `npm run build`, then `npm run manual:videos -- --only <id>` (all three languages). It writes
     `docs/manual/videos/<lang>-<id>.mp4` (H.264 + AAC voice, versioned, 1.5 MB max each) and `.vtt` (captions); the app
     plays them inside the manual window, captions switchable. Look at a frame of each new video (`ffmpeg -ss 6 -i <file>
-frames:v 1 <png>` in the scratchpad) and check its loudness (`-af volumedetect`) before committing; a new voice
     needs its credit in `voices.mjs`, then `npm run notices`.
5. `npx vitest run tests/unit/manual.test.ts`, then the full `verify`.

## Rules

- **Only the fictitious fixture ever appears in a picture.** The capture script imports `fixtures/cv-fixture.json`
  and nothing else; never add an option to use another project, never capture the real app by hand — the privacy
  check reads text, not pictures.
- Videos are versioned MP4 files (ADR 0030): re-record only the flows that changed, so git history grows slowly.
  Pictures are WebP from the script only.
- Pictures change only when their screen changed: re-capture what you touched, not everything, so git history
  grows slowly.
