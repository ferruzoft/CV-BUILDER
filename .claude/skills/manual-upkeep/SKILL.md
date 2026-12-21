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
   - Links: only to other chapters (`04-variants.md`) or `https://` pages.
3. **Pictures.** Edit or add the entry in `scripts/manual/shots.mjs` (how to reach the screen, what to frame or
   point at, by `data-testid`; frames are numbered in the order listed, so list them top to bottom). Then:
   ```bash
   npm run build
   npm run manual:shots -- --only <id>[,<id>…]     # all three languages; add --lang es for one
   ```
   **Look at every regenerated picture** with the Read tool: frames on the right element, numbers matching the text,
   nothing cut off. The script fails rather than frame something hidden.
4. **Videos** (`VIDEOS` in `shots.mjs`, listed in `docs/manual/videos.json`): if a recorded flow changed, say so in
   the work package summary. `npm run manual:videos` writes `release/manual/<lang>-<id>.webm` (git-ignored); the user
   uploads them to a GitHub release. The app shows the video buttons only once it knows that release's download URL:
   `baseUrl` in `videos.json`, or — when the address contains words of the owner's private data (the GitHub user
   name can), which `check:privacy` rejects in versioned files — `RENDERER_VITE_MANUAL_VIDEOS_URL` in the
   git-ignored `.env.local`, read at build time. Build the installers after setting it.
5. `npx vitest run tests/unit/manual.test.ts`, then the full `verify`.

## Rules

- **Only the fictitious fixture ever appears in a picture.** The capture script imports `fixtures/cv-fixture.json`
  and nothing else; never add an option to use another project, never capture the real app by hand — the privacy
  check reads text, not pictures.
- Never commit videos (size; D20). Pictures are WebP from the script only.
- Pictures change only when their screen changed: re-capture what you touched, not everything, so git history
  grows slowly.
