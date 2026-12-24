# Backlog — improvements after the MVP

Requested on 2026-12-19 (items 1–11; items 12–15 and the privacy design of item 5 added the same day; items 16–17
on 2026-12-20, analysed at commit `984f210`; item 18 the same day), analysed against the code at commit `097c344`. Nothing here is implemented yet;
each item is worked on only when the user asks. Effort: **S** (hours), **M** (about a day), **L** (several
days, needs a spike).

Every item's definition of done includes its docs (README, the user manual in docs/manual, CLAUDE.md, the skills it touches)
— that is request 11, applied item by item rather than as a separate task.

## Summary

| #   | Improvement                                         | Today                                                                | Code impact                                    | Effort |
| --- | --------------------------------------------------- | -------------------------------------------------------------------- | ---------------------------------------------- | ------ |
| 1   | Language and appearance on the welcome screen       | Language only in Settings; dark mode follows the OS, no choice       | Renderer + main (preferences, native theme)    | S–M    |
| 2   | Appearance option in Settings                       | Not there                                                            | Shares the control of #1                       | S      |
| 3   | Export screen in tabs (single file / batch)         | One long page: form, metadata, export, batch, inspect                | Renderer only                                  | M      |
| 4   | Remove `.md` files nobody reads any more            | Brief and `PLAN.md` still referenced by CLAUDE.md, README and skills | Docs and skills only                           | S      |
| 5   | No `.md`, agent or skill mentions the seed file     | 10 Markdown files name it; the privacy guard depends on it           | Docs, fixture, files only the user can edit    | M      |
| 6   | Users add their own themes                          | Already data-only (folder), but no import button                     | None for authoring; import/export is new       | S / M  |
| 7   | Users add their own fonts                           | Closed list of 4 fonts in code                                       | Core, main, renderer, DOCX, zip                | L      |
| 8   | Custom rating icons (e.g. a tooth for a dentist)    | 5 fixed styles; half steps already supported                         | Core (HTML + DOCX raster), main, renderer, zip | L      |
| 9   | Way back to the home screen with a CV loaded        | Home appears only when no project is open                            | Renderer (+ native menu entry)                 | M      |
| 10  | First-run wizard and tour, repeatable from the menu | None                                                                 | Renderer, main (menu, preferences), E2E        | M–L    |
| 11  | Update CLAUDE.md, USER_GUIDE.md and README.md       | —                                                                    | Part of each item                              | —      |
| 12  | README and user guide in en, es-MX and pt-BR        | English only                                                         | Docs + a drift check                           | M      |
| 13  | Open-source licence (MIT or similar)                | `"license": "UNLICENSED"`, no LICENSE file                           | Docs, package metadata, licence checks         | S–M    |
| 14  | Starter kit: example JSON + guide + AI prompt (zip) | Welcome says "import a JSON" without saying which or how             | Resources, main (zip + save), renderer, tests  | M      |
| 15  | Help tips on technical terms (parser, ATS…)         | Short hints in some places; terms such as "parser" unexplained       | Renderer component + i18n texts                | M      |
| 16  | Help tip cut off at the edge of a panel (bug)       | The bubble opens to the right and is clipped by its scrolling panel  | Renderer (HelpTip) + E2E                       | S      |
| 17  | CV preview in its own window, kept in sync          | Preview only inside each screen's pane (two panes in _Compare_)      | Main (window, relay), preload, renderer, E2E   | M–L    |
| 18  | Illustrated user manual in the app (es, pt, en)     | A text-only USER_GUIDE.md in English, outside the app                | Docs, capture scripts, main, renderer, a skill | L      |
| 19  | Check what the computer needs before it fails       | Requirements only in the README; an unsupported OS just fails        | Installer config, main (startup check), docs   | M      |
| 20  | Starter kit: fill the JSON by hand, without an AI   | The kit's guide lists fields but assumes an AI does the work         | Starter kit READMEs (3 languages), one test    | S      |
| 21  | CV readiness score (gamified, 0–100 %)              | ATS review lists findings per check; no overall score or next steps  | Core (score), renderer (Home, editor), i18n    | M–L    |
| 22  | Remove unused dependencies, code and Markdown       | Not audited since the MVP                                            | package.json, files, notices                   | S      |
| 23  | A summary for the GitHub "About" box                | None (the repository is not published yet)                           | Text for the user to paste                     | S      |
| 24  | Manual videos that play without downloading (MP4)   | WebM files attached to the release: the browser downloads them       | Video script, manual window, maybe installer   | M      |
| 25  | No SmartScreen warning, the legal way (signing)     | Unsigned installers: "Windows protected your PC" the first time      | Signing setup, build config, docs; user's cost | M      |
| 26  | Manual: file properties, batch export, inspect      | Chapter 6 names them in a line each; the video skips them            | Manual (3 languages), pictures, videos, script | M      |
| 27  | Female voice-over in the manual videos (es/pt/en)   | Silent videos with a drawn pointer                                   | Video script, TTS, captions, skill             | M–L    |
| 28  | Responsive layout: no overlapping buttons           | At 1024 px the editor's columns squeeze; buttons fall under inputs   | Renderer CSS, an E2E layout check              | M      |
| 29  | A loading screen while the app starts               | Nothing shows until the window is ready (long with the portable)     | Main (splash window), packaging, docs          | M      |
| 30  | Security skills: audit, remediation, PR review      | Security rules spread over ADRs and the `review` skill               | Skills, scripts, docs                          | M      |
| 31  | Hardening from the first audit                      | Not audited as a whole since the MVP                                 | Main (imports), core (exports), tests          | M–L    |
| 32  | Confirm before acting, report when done             | Browser `confirm()` in 3 places; export and most deletes ask nothing | Renderer (dialog, notices), i18n, manual       | M      |
| 33  | Say that an update keeps your CVs                   | The installer replaces an older version without saying a word        | Installer script (NSIS), main, i18n, docs      | M      |
| 34  | Build the installers with a current NSIS            | electron-builder's default NSIS (3.0.4.1) has two published holes    | Build config, installer and portable scripts   | S–M    |
| 35  | An import error says which line to fix              | "Not the expected format" and one technical line in English          | Core (import), main, renderer, i18n, manual    | M      |
| 36  | Say what an accepted file had that was not imported | A section whose name is misspelled is left out without a word        | Core (migrations), renderer, i18n, manual      | S–M    |
| 37  | Linux, tested and packaged with Docker              | Only compiled in WSL2; its tests never ran and nothing is published  | Docker files, a script, packaging, CSS, docs   | M      |
| 38  | Do not leave a copy of the installer behind         | 142 MB stay in the user's profile, also after uninstalling           | Installer script (NSIS), `check:update`        | S      |

Suggested order (each is a work package with its own review and commits):

1. **Cleanup** — #4 and #5, so later docs changes land on a clean base. ✅ Done 2026-12-19 (ADR 0016).
2. **Licence and publishing readiness** — #13 (depends on the privacy work of #5). ✅ Done 2026-12-19 (ADR 0017).
3. **Preferences** — #1 and #2: they are the base of the wizard. ✅ Done 2026-12-19 (ADR 0018).
4. **Home and tutorial** — #9 and #10, designed together (the wizard's first step is the home screen). ✅ Done
   2026-12-19 (ADR 0019).
5. **Export tabs** — #3. ✅ Done 2026-12-19 (ADR 0020).
6. **Themes** — #6. ✅ Done 2026-12-19 (ADR 0021).
7. **Fonts** — #7. ✅ Done 2026-12-19 (ADR 0022).
8. **Starter kit and help tips** — #14 and #15, right after the fonts as the user asked (2026-12-19). ✅ Done
   2026-12-19 (ADR 0023).
9. **Rating icons** — #8 (reuses the import, validation and zip plumbing built for fonts). ✅ Done 2026-12-20
   (ADR 0024).
10. **Help tip fix and preview window** — #16 and #17, before the translated docs as the user asked
    (2026-12-20), so the guides describe the window once. ✅ Done 2026-12-20 (ADR 0025).
11. **Docs in three languages** — #12: the README only, since the manual becomes the user guide (D21). ✅ Done
    2026-12-20 (ADR 0026).
12. **Illustrated user manual** — #18, last as the user asked (2026-12-20); see D21 on how it relates to #12. ✅ Done
    2026-12-20 (ADR 0027).
13. **Cleanup** — #22, first, so the rest lands on a clean base. ✅ Done 2026-12-21.
14. **Starter kit by hand and the GitHub summary** — #20 and #23 (texts only). ✅ Done 2026-12-21.
15. **Requirements check** — #19. ✅ Done 2026-12-21 (ADR 0028).
16. **CV readiness score** — #21, the largest; it needs the clean base and touches Home and the editor. ✅ Done
    2026-12-21 (ADR 0029).

From 2026-12-22 work is organised by version (`release-workflow` skill): each package below goes on a feature branch
of its version and reaches `main` with the approved version.

17. **v0.1.1 — videos that play** — #24 (branch `v0.1.1-mp4-videos`). ✅ Done 2026-12-22 (ADR 0030).
18. **Signed installers** — #25: **on hold** (the user, 2026-12-22); the research is kept in the item for a later
    version.
19. **v0.1.1 — responsive layout** — #28 (branch `v0.1.1-responsive`), first: pictures and videos are captured after
    it. ✅ Done 2026-12-22 (ADR 0031).
20. **v0.1.1 — the export chapter** — #26 (branch `v0.1.1-export-manual`): text, pictures and videos. ✅ Done
    2026-12-22 (ADR 0032).
21. **v0.1.1 — voice-over** — #27 (branch `v0.1.1-voice-over`), last: it re-records every video once, with the
    flows of #26 included. ✅ Done 2026-12-22 (ADR 0033).

Version 0.1.2 (requested 2026-12-23; branch `v0.1.2`), each package on its own feature branch:

22. **Security skills** — #30 (branch `v0.1.2-security-skills`), first: its audit feeds the next package. ✅ Done
    2026-12-23 (ADR 0034).
23. **Hardening** — #31 (branch `v0.1.2-hardening`): the audit's findings, fixed and tested. ✅ Done 2026-12-23
    (ADR 0035).
24. **Confirmations and notices** — #32 (branch `v0.1.2-confirmations`). ✅ Done 2026-12-23 (ADR 0036).
25. **Loading screen** — #29 (branch `v0.1.2-splash`). ✅ Done 2026-12-23 (ADR 0037).
26. **Updating over an older version** — #33 (branch `v0.1.2-update-notice`), after the loading screen: both touch
    packaging and start-up. ✅ Done 2026-12-23 (ADR 0038).
27. **Documentation pass** (branch `v0.1.2-docs`) — the READMEs, the manual (pictures and videos where flows changed),
    `CLAUDE.md` and the skills. ✅ Done 2026-12-23, with the `/doctor prompt-audit` suggestions the user accepted (branch
    `v0.1.2-prompt-audit`: stale facts and conflicting rules in `CLAUDE.md` and the skills).
28. **Import errors** — #35 (branch `v0.1.2-import-errors`), added by the user before closing the version. ✅ Done
    2026-12-23 (ADR 0040).

Version 0.1.3 (approved 2026-12-24; branch `v0.1.3`), each package on its own feature branch:

29. **Linux with Docker** — #37 (branch `v0.1.3-linux`), first: an evaluation. ✅ Done 2026-12-24 (ADR 0041).
30. **What was not imported** — #36 (branch `v0.1.3-unused-keys`). ✅ Done 2026-12-24 (ADR 0042).
31. **A current NSIS** — #34 (branch `v0.1.3-nsis`), last: every installer check is repeated. ✅ Done 2026-12-24 (ADR 0043).
32. **No copy of the installer** — #38 (branch `v0.1.3-installer-copy`), added by the user on 2026-12-24. ✅ Done the same day.
33. **Security audit before closing** (branch `v0.1.3-audit`) — `docs/security/audit-2026-12-24.md`. ✅ Done 2026-12-24.

## Decisions

All recommendations below were accepted by the user on 2026-12-19 (D14 and D15, added later, the same day).
D16–D21 were accepted by the user on 2026-12-20. Packages 10–12 wait until the user asks to start them.
D22–D27 were accepted by the user on 2026-12-21, with the order of packages 13–16.
D33–D36 (version 0.1.2) were accepted by the user on 2026-12-23; D37 (item 33, requested the same day) was accepted
by the user on 2026-12-23 too. D38 (item 35) was asked for by the user the same day, for this version. D39 (item 37)
follows the evaluation the user asked for on 2026-12-24. D28 was accepted by the user on 2026-12-22; D29 is on hold; D30–D32 were accepted on 2026-12-22, D31 narrowed by the
user to free voices only: Piper, or the voices built into Windows (no paid or cloud service).

| Id  | Question                                                                                                | Recommendation                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| --- | ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Appearance options                                                                                      | **System** (default, follows Windows/macOS), **Light**, **Dark**. High contrast later, if wanted: it needs a third palette and its own contrast audit.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| D2  | Keep the automatic "seed file found, import it?" offer on the welcome screen?                           | **Remove it.** _Import a file_ covers the same need with no special file name; the test-only variable stays (renamed, see #5).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| D3  | Where does the privacy check get the real values once the seed file is gone? (#5)                       | Real values from the app's own project (`<app folder>/data/cv.json`); the fictitious replica in `fixtures/` as the hook's self-test. See #5 for why.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| D4  | Old ADRs that name the seed file                                                                        | Reword them generically ("the private seed"); add ADR 0016 for the new privacy source. The alternative — leaving history untouched — contradicts request 5.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| D5  | Replace `docs/PLAN.md` with this backlog?                                                               | **Yes.** Phase history stays in git and in the ADRs' "Phase" field.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| D6  | Font formats accepted                                                                                   | **TTF only** (and OTF with TrueType outlines). Word embeds TrueType reliably; WOFF/WOFF2 and CFF-based OTF would work in the PDF but not in the DOCX.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| D7  | Where custom rating icons live                                                                          | A **library** in the app folder (`icons/`), usable by any theme and chosen per variant, rather than inside one theme folder.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| D8  | Re-run the tutorial from where?                                                                         | Settings → _Repeat tutorial_, the home screen, and the native **Help** menu.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| D9  | Deleting `PROMPT_Claude_Code_CV_Builder_Electron.md` (git-ignored; a deny rule protects it from Claude) | The user deletes it, or approves the deletion explicitly when the cleanup starts.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| D10 | Should the app's Spanish and Portuguese UI texts also be labelled es-MX and pt-BR?                      | Keep the `es` / `pt` codes; their wording is already Latin-American Spanish and Brazilian Portuguese. Review them together with the translated guides.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| D11 | Which licence? (#13)                                                                                    | **MIT**: shortest, compatible with every shipped dependency, maximum reuse. Apache-2.0 if an explicit patent grant matters; GPL-3.0 only to force derivatives open.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| D12 | Who is the copyright holder in LICENSE? (#13)                                                           | The GitHub handle or "CV Builder contributors", not the owner's real name: the privacy rule (and `check:privacy`) treats that name as private.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| D13 | Commits carry the author's personal e-mail; publish the history as it is? (#13)                         | Switch to the GitHub no-reply address from now on; before going public, either rewrite the author e-mail (user runs it; needs a force push) or publish a squashed fresh history.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| D14 | Which format does the starter kit's example use? (#14)                                                  | The **seed format** (top-level `person`, `experience`, `education`…, texts as `{ "en": …, "es": … }`): short, readable, multilingual, and what an AI fills in reliably. The app keeps importing CV Builder projects and JSON Resume too; the guide says so.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| D15 | Hover tooltips or click/keyboard help buttons? (#15)                                                    | A small **"?" button** next to the term that opens a short explanation (a "toggletip"): works with keyboard, screen readers and touch, unlike hover-only tooltips.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| D16 | How does the help bubble stay readable wherever its "?" is? (#16)                                       | Show it in the page's **top layer** (popover) placed next to the "?" with CSS anchor positioning, flipping left or up when there is no room, so no panel can clip it. If the spike shows a gap, fall back to measuring and clamping it to the window.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| D17 | What does the preview window show? (#17)                                                                | **What the screen it was opened from shows**: the active variant and language from the editor, themes and export; both compared variants side by side from _Compare_. One window, reused; it follows changes live, unsaved theme edits included.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| D18 | Where do the manual's screenshots and videos come from? (#18)                                           | **Generated by a script** (Playwright driving the real app with the fictitious fixture, a fixed window size and scale), with the arrows and coloured frames drawn by the script on the elements it points at. Never captured by hand: the privacy check cannot read pictures, and a script redoes every image in every language after a UI change.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| D19 | Image format and weight (#18)                                                                           | **WebP** screenshots (Chromium encodes them, no new tool), about 40–80 KB each, committed and shipped with the app; a test keeps the manual under a size budget (≈ 1.5 MB per language) and fails when it grows past it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| D20 | Where do the videos live? (#18)                                                                         | **Few and short** (one per main task, ≤ 30 s, silent, WebM) as **assets of each GitHub release**, linked from the manual (a screenshot opens the video in the browser): not in git history, not in the installer. Every step is also in screenshots, so the manual works offline. Alternative: ship them in the installer (≈ +10–20 MB).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| D21 | The manual and the USER_GUIDE (#12) would say the same twice                                            | **One guide**: the manual's Markdown pages become the user guide in the three languages (GitHub shows them too), and package 11 translates only the README. Otherwise the guide is translated in package 11 and rewritten as the manual in package 12.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| D22 | What should the requirements check (#19) check?                                                         | **Not Node or environment variables**: the installed app carries its own runtime (Electron includes Node and Chromium), so the person you give it to installs nothing else. Check what can really fail: an unsupported OS version or processor (refused by the installer or the OS, with a clear message), a data folder that cannot be written, too little disk space, missing app files — and, only for people building from source, Node and npm versions.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| D23 | In which language do those messages appear?                                                             | The **operating system's** language: Spanish or Portuguese when it is one of those, English otherwise (as the user asked). The app's own language preference applies once it has started.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| D24 | Filling the starter kit's JSON without an AI (#20)                                                      | Two paths in the guide: **recommended**, start with an empty CV and type it in the app (the editor guides each field); **or** edit the example JSON in a free text editor that marks JSON mistakes, step by step, with the five usual mistakes and how the import error points at the line.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| D25 | What does the score (#21) measure, and what is it called?                                               | **"CV readiness"**, not "ATS %": no tool can know how a particular company's system reads a CV, and promising it would mislead. It combines content completeness (contact, headline, summary, dated experience, education, skills, translations) with the ATS review's checks for the active variant and language; each missing point says what to do and how much it adds.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| D26 | How to find unused dependencies and files (#22)?                                                        | Run a dead-code and dependency finder (knip) **once through npx**, without adding it to the project; remove what it and a manual check confirm, update the notices. Add it to `verify` only if it finds something it would keep finding.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| D27 | GitHub "About" box (#23)                                                                                | **English** (GitHub shows one text), ≤ 350 characters, plus topics; the user pastes it when publishing (ADR 0017's step). Spanish and Portuguese versions for the user's own use.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| D28 | Where should the manual videos (#24) play?                                                              | **Inside the manual window, from the installer**: MP4 (H.264) files bundled with the app and played by a `<video>` element — offline like the rest of the app, no browser, no download, no address to configure. Measure the size first (WebM total today: 25 MB; the installer is 129 MB). If it is too large: MP4 on GitHub Pages, which plays in the browser.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| D29 | How to avoid the SmartScreen warning (#25) legally?                                                     | **Sign the installers** with a code-signing certificate tied to the user's identity: Microsoft's cloud signing service if it is offered in the user's country, otherwise a certificate from a certification authority. A spike confirms availability, price and what the user must provide before anything is bought. Microsoft Store distribution is the alternative.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| D30 | What does the export chapter (#26) show, and with how many videos?                                      | **Three sections, each with numbered steps and a picture**: _File properties_ (step 3: what each property is, editing one, going back to the proposal, placeholders such as {nombre}), _Batch_ (pick variants, languages and formats; _Before exporting_; the folder) and _Inspect a file_ (open a PDF or Word and read its properties). **One video per section** (proposed: `videos.json` maps a chapter to a list; implemented as links in the chapter's own Markdown, ADR 0032); the current export video also opens step 3 and edits a property.                                                                                                                                                                                                                                                                                                                                                                                        |
| D31 | Which voice reads the videos (#27)?                                                                     | **A spike before choosing**, in this order: (1) Piper, open-source and offline, if each language has a female voice whose licence allows redistribution; (2) Microsoft's neural voices (Azure, free tier of 0.5 M characters a month; a key in `.env.local`, never in git) if Piper has none; (3) the voices built into Windows (here: Zira en-US and Sabina es-MX, female; no pt-BR without a language pack) only for drafts. The narration text is also shown as captions in the player.                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| D32 | How should the app adapt to the window size (#28)?                                                      | **No overlaps and no sideways scrolling from 1024×640 (the minimum window) up**: below about 1360 px the editor's side panel (preview, translations) narrows and can be folded; rows of fields wrap their buttons onto their own line instead of under the next control; an E2E check walks every screen at 1024, 1280 and 1600 px and fails on overlapping controls, clipped buttons or a page wider than the window.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| D33 | What should the loading screen (#29) be, and where does the delay come from?                            | **A small window shown at once by the app** (logo, name, an animated bar drawn with CSS — no GIF, no network), closed when the main window is ready. A spike first measures where the time goes: the portable version unpacks itself before the app can run, so for that part the packager's own splash picture (`portable.splashImage`) is the only way; the installer already shows its progress.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| D34 | What do the security skills (#30) cover?                                                                | **Three procedures written here** (nothing downloaded): `security-audit` (threat model of this app, checklist with evidence — Electron baseline, IPC, every file the app reads, every file it writes, dependencies through `npm audit`, the repository's own guards), `security-fix` (turn findings into fixes with tests and an ADR; third-party advisories into a `deps-upgrade` plan) and a PR-review mode of the audit for a branch someone else sends (new network access, code execution, install scripts, obfuscation, weakened CSP or guards, dependency changes).                                                                                                                                                                                                                                                                                                                                                                   |
| D35 | What does hardening (#31) protect against?                                                              | **Files from outside and files the app makes**: every import (project JSON and zip, JSON Resume, themes, fonts, icons) rejects damaged or hostile input — wrong type, too large, zip bombs, paths that leave their folder — with a clear message in the interface language instead of a crash; exports never carry active content (no scripts or JavaScript actions in PDF, no macros or external links that run in Word, no unsafe links), checked on the written file.                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| D37 | How does an update say that the CVs are kept (#33)?                                                     | **The installer asks before replacing**: when an installed CV Builder is found (the uninstall entry the installer itself writes, with its version), a message in the system's language — Spanish or Portuguese when Windows is in one of them, English otherwise, as in ADR 0028 — says which version is there and which comes, that it will be replaced, and that CVs, themes, fonts and backups stay (they live in the user's data folder, which installing and uninstalling never touch). Continue or cancel; a silent install (/S) continues. The same version says it will be repaired; an older installer over a newer version warns that the newer one goes and suggests cancelling. The **portable** installs nothing: when its data was last opened by another version, the app says once, at start, that the data was kept and is shared with the installed app (in the interface language, or the system's when none was chosen). |
| D38 | What does an import error say (#35)?                                                                    | **What to fix, where and how, in the person's language**: up to ten problems, each with its line and column, the way there with the file's own names, what is wrong and how to write it, and the line itself; a button copies the list for whoever made the file. JSON that does not parse gives its first error only. A file that is too large says its size, the limit and the part that takes the most. No repair on its own: the app would be guessing what a CV says.                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| D36 | Which actions ask first and which report success (#32)?                                                 | **One accessible dialog of the app** (not the browser's `confirm()`) before anything that deletes, replaces or writes files — export, batch export, deleting an item, section, field, language, variant, theme, font or icon, replacing the CV, restoring a backup — saying what will happen; and **one notice** after it worked (with _Open folder_ for exports and _Undo_ where the editor can undo). Cancelling changes nothing.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| D39 | How does Linux get tested and published (#37)?                                                          | **With Docker, from any system, and without an AppImage**: `npm run check:linux` runs the unit and E2E suites in Ubuntu, then installs the `.deb` on a clean Ubuntu and the `.rpm` on a clean Fedora, neither with Node.js, and opens the app. The package manager installs whatever library is missing; an AppImage can neither do that nor say what it lacks, and on Ubuntu 24.04 it would run without Chromium's sandbox. Published as **experimental** until someone uses it on a real desktop.                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| D40 | What does the app say when it leaves out part of an accepted file (#36)?                                | **It lists it under the notice, and still imports the file**: unknown keys with the similar name when there is one, what a JSON Resume has and the app cannot use, dates it cannot read and keys written twice. Notes (`$`, `_`, `//`) and empty values are not told. ADR 0042.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| D41 | The newer NSIS does not build as electron-builder runs it (#34): wait, or work around it?               | **Work around it**: a hook calls the same compiler directly, as electron-builder's own fix will. What failed was building, not the installers. It goes with the next electron-builder. ADR 0043.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

---

## 1. Language and appearance on the welcome screen

**Status.** ✅ Done 2026-12-19 (ADR 0018), as proposed. The native menu's language stays with item 10.

**Today.** `WelcomeScreen.tsx` offers import / start empty only. The UI language is chosen in Settings and
stored in `localStorage` (`src/renderer/src/i18n/index.ts`). The app **already has a dark palette**
(`global.css`, `@media (prefers-color-scheme: dark)`, contrast ratios noted), but it only follows the OS.

**Proposal.**

- A small bar at the top of the welcome card: **Language** (Español / Português / English, applied
  instantly) and **Appearance** (System / Light / Dark).
- Appearance is applied by main with `nativeTheme.themeSource = 'system' | 'light' | 'dark'`. Chromium then
  updates `prefers-color-scheme`, so the existing CSS works unchanged, and native parts (title bar,
  scrollbars, dialogs on macOS) follow too.
- Move UI preferences (language, appearance, tutorial done) from `localStorage` to a main-owned
  `preferences.json` in the app folder, read **before the window is created**: no light flash on a dark
  start (the window's `backgroundColor` is fixed to `#f7f7f8` today), and main can localize the native menu
  (see #10). Migrate the existing `localStorage` language once.
- The CV itself (preview, PDF, DOCX) is **never** affected by the app's appearance: pages stay as the theme
  defines them. Say so in the USER_GUIDE.

**Impact.** New IPC pair `getPreferences` / `setPreferences` (Zod contract, `ipc-channel` skill; update the
`cvApi` key list in `app-shell.spec.ts`), `src/main/index.ts` (apply before window creation), welcome screen,
i18n keys in es/pt/en. Audit the 34 literal colours in `global.css` in dark mode now that users can force it.

**Tests.** E2E: choose Dark on the welcome screen → `matchMedia('(prefers-color-scheme: dark)')` is true,
persists after restart; choose a language → UI text changes and persists. Visual snapshots must stay
unaffected (they render PDF pages, not UI).

## 2. Appearance in Settings

**Status.** ✅ Done 2026-12-19 (Settings → _Interface_, same component as #1). The optional View → Appearance
menu item was left out: the menu is localized in item 10, so it waits for that.

**Proposal.** An _Appearance_ card next to _Interface language_ in `SettingsScreen.tsx`, reusing the same
component as #1 (one control, two places). Optionally also **View → Appearance** in the native menu.

**Impact.** Renderer only once #1 exists. **S.**

## 3. Export screen in tabs

**Status.** ✅ Done 2026-12-19 (ADR 0020), as proposed; testids kept, new `export-mode-*`. Also fixed: work
screens ignored the notice banner's height, so the page scrolled and the export button fell out of view.

**Today.** `ExportScreen.tsx` stacks: "What to export" (variant, language, theme, page size, formats, file
name), the metadata panel, the export button, then **batch export**, then **inspect a file**. Batch sits
below the fold and its relation to the metadata is not visible.

Key fact for the design: **metadata belongs to the variant** (Phase 5, ADR 0013), with placeholders filled
per language. A single export and a batch use the same metadata: the batch uses each chosen variant's own.

**Proposal.** Tabs at the top of the export column (remembered between visits):

1. **Single file** (default) — numbered steps: ① variant, language, theme, page size → ② formats and file
   name → ③ document properties (collapsible, with a status badge such as "Complete" or "2 fields empty") →
   sticky **Export** button. The right column keeps Preview / What the parser sees / ATS review.
2. **Batch** — choose variants × languages × formats; before the button, a **pre-flight list**: one row per
   chosen variant with its metadata status and an _Edit properties_ link that opens the Single file tab on
   that variant. The right column shows the list of files the batch will write (count = variants ×
   languages × formats) instead of a preview.
3. **Inspect a file** — the existing tool, moved out of the way.

**Impact.** Renderer only (`ExportScreen`, `BatchExport`, `InspectFile`, CSS, i18n). Keep every existing
`data-testid` so the E2E suite keeps working; add `export-tab-*`. **M.**

## 4. Remove Markdown files nobody reads any more

**Status.** ✅ Done 2026-12-19. The brief was deleted by the user; `docs/PLAN.md` removed; CLAUDE.md, README
and the skills point to this backlog. `.claude/evals/` kept (optional, never run without the user's OK).

| File                                                       | Still used?                                                                                                                   | Proposal                                                                                                                                  |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `PROMPT_Claude_Code_CV_Builder_Electron.md`                | Git-ignored, local only; cited by `phase-workflow/steps/00-preflight.md`; protected by a deny rule in `.claude/settings.json` | Delete (D9); drop the citation; the user removes the deny rule (Claude may not edit `settings.json`).                                     |
| `docs/PLAN.md`                                             | All phases done. Cited by CLAUDE.md, README (×2), `phase-workflow` (description, preflight, docs-commit step), `review` skill | Delete; this backlog takes its place (D5); rewrite those citations. `phase-workflow` triggers become "backlog item N" as well as "phase". |
| `docs/adr/*`                                               | Yes: code comments and docs cite ADR numbers; they record why                                                                 | Keep.                                                                                                                                     |
| `docs/COMPATIBILITY.md`, `docs/PACKAGING.md`               | Yes: `deps-upgrade` skill, `check:compat`, building installers                                                                | Keep.                                                                                                                                     |
| `.claude/skills/verify/references/reference-validation.md` | Only while the git-ignored `reference/` folder exists                                                                         | Keep while `reference/` exists; delete together with it.                                                                                  |
| `.claude/evals/` (not Markdown)                            | Skill-trigger evals; each full run spends real usage                                                                          | Optional removal; mention it to the user.                                                                                                 |

**Impact.** Docs and skills only. **S.**

## 5. No Markdown, agent or skill names the seed file

**Status.** Privacy design (real values from the app's project, fictitious replica as the hook's self-test,
D3) approved by the user (2026-12-19). ✅ Done 2026-12-19 (ADR 0016): no Markdown, skill or agent names the seed file; the app
discovers no seed (`CV_BUILDER_E2E_IMPORT` for tests); the fixture already mirrored the seed's shape (only
fewer items), so it is unchanged. Found on the way: one word of a real company name in a skill file since the
skills were created — removed from the tree; still in the history (and on the remote). The whole-value check
missed it, so the user applied a fragment-matching version of `check:privacy` (no false positives; the
history scan reports that one leak).

**Where it appears today.** Markdown: CLAUDE.md, README, USER_GUIDE, ADRs 0004/0006/0007, skills `review`,
`write-tests`, `phase-workflow` (preflight), `verify` (reference-validation). The agent `reviewer.md` does
not name it. Outside Markdown (not covered by the request, listed for the decision): `.gitignore`,
`.prettierignore`, `eslint.config.mjs`, `scripts/check-privacy.mjs`, `.claude/settings.json`,
`.claude/hooks/pre-commit-privacy.sh`, `src/main/project-handlers.ts` (auto-detection), the welcome screen
strings, `tests/e2e/helpers/launch.ts` (`CV_BUILDER_SEED`, `CV_BUILDER_SEED_AUTODETECT`).

**The catch.** `check:privacy` — the git pre-commit hook and the first step of `verify` — finds leaks by
searching every versioned file for the **real** values (name, e-mail, phone, profile URLs, employers,
institutions), and it reads them from that file. If the file is deleted, the check silently checks nothing.

**The user's proposal** (2026-12-19): keep in `fixtures/` a replica of the seed with modified data and let
the hook use it. Evaluated:

- The replica is right for everything that needs _a_ seed: tests, E2E imports, examples in the docs. It
  already exists — `fixtures/cv-fixture.json` (seed format v1, fictitious, enforced by
  `tests/unit/fixture.test.ts`). Proposal: refresh it so it mirrors the real seed's **shape** (same
  sections, similar item counts, field kinds, rating values, date formats) with invented values; it becomes
  the only seed the repository talks about.
- It **cannot** be the hook's list of values to look for: a replica holds invented values, so the hook
  would search for "Ana Lucía Ejemplo" and never notice the real name in a file. And since the replica is
  versioned, it would also flag itself and every test that uses it. A leak detector has to know the secret
  it guards — that list must stay out of git.
- Rejected variant: a versioned list of **hashes** of the real values. Names, e-mails and phones are short
  and guessable, so anyone could confirm "is the owner X?" by hashing candidates.

**Adapted design (recommended).**

- The hook takes the real values from the app's own project, `<app folder>/data/cv.json` (outside the
  repository, so never versioned; always up to date, still there after the seed file is deleted). An optional
  `CV_BUILDER_PRIVATE_DATA` variable points it at another file.
- The fixture replica is the hook's **self-test**: before scanning, it must find the fixture's invented
  values in `fixtures/cv-fixture.json`; if it cannot, the scanner is broken and the commit is blocked. This
  is where the user's idea pays off: it proves the guard works on every commit.
- With no private data on the machine (a fresh clone), the hook says so on every commit instead of skipping
  in silence.

**Proposal (rest of the item).**

- Markdown: speak of "your private CV data (the app's data folder, git-ignored files)" and of "the fixture",
  never the seed file name. Keep the rule itself in CLAUDE.md: it is what protects the data.
- Product: remove the auto-detection (D2); rename `CV_BUILDER_SEED` to `CV_BUILDER_E2E_IMPORT` (a file the
  welcome screen offers in tests) and drop `CV_BUILDER_SEED_AUTODETECT`.
- Keep the seed file name in `.gitignore` (and the ESLint import ban): an ignore rule is a guard, not a
  reference, and costs nothing.
- **The user must edit** (deny rules stop Claude): `scripts/check-privacy.mjs` (new source and self-test),
  `.claude/hooks/pre-commit-privacy.sh`, `.claude/settings.json` (deny entries for the seed and the brief).
  Claude prepares the exact changes as a patch for the user to apply, and verifies them afterwards with a
  leak probe (a temporary file holding one real value must block the commit; it is deleted right after).

**Impact.** Docs, skills, fixture, a small main/renderer change, E2E helper, the privacy script (by the
user). ADR 0016 records the new source. **M.**

## 6. Users add their own themes

**Status.** ✅ Done 2026-12-19 (ADR 0021): _Import a theme…_ (zip, or a folder's manifest.json),
_Export this theme…_ (built-in ones too), delete (existed); a taken id is imported as a copy, never replaced;
USER_GUIDE "Add a theme" and CREATING_THEMES "Sharing a theme".

**Today — already agnostic.** A theme is a folder (`manifest.json` + stylesheet) in `<app folder>/themes/`.
The app finds it when the Themes screen opens; an invalid one is listed with the reason. **No code change and
no rebuild.** The project zip already carries user themes.

**Limits that would need code:** a layout other than the 4 (`single-column`, `sidebar-left`,
`sidebar-right`, `banner-header`); fonts outside the registry (#7); rating graphics outside the fixed styles
(#8); images (a logo or background) — CSS `url(data:…)` would reach the PDF but not the DOCX.

**Gap.** "Upload" means copying a folder by hand today. **Proposal:** on the Themes screen, _Import theme…_
(a `.zip` or a folder) validated like the project zip — untrusted input, allow-listed names, size budget,
manifest validated, never overwriting a theme silently — plus _Export theme_ (to share it) and _Delete_ for
user themes. Reuse the zip code from Phase 6.

**Docs.** USER_GUIDE: "Add a theme" step by step (import, check the preview and the ATS review); link to
CREATING_THEMES.md for authoring. **S** (docs) / **M** (import/export).

## 7. Users add their own fonts

**Status.** ✅ Done 2026-12-19 (ADR 0022): own sfnt reader (no dependency), _Add a font…_ with localized
reasons, delete when unused, fonts travel in theme and project zips; spike confirmed Word embeds a user TTF.

**Today — not agnostic.** `src/core/themes/fonts.ts` has a closed list (Arimo, Carlito, Lato, PT Serif)
with files in `resources/fonts/`, a hand-measured `lineRatio`, and the four styles. A manifest's `font` must
be one of them. A new font means a code change and a rebuild.

**What the user needs to know (to put in the guide):**

- Format **.ttf** (D6). One file per style; **Regular** required, Bold / Italic / Bold Italic recommended
  (without them, the PDF and Word fake them, which looks worse).
- The licence must **allow embedding** (the font's `fsType` flag): open licences such as SIL OFL or Apache
  are fine; many commercial fonts are not.
- It must contain the characters of the CV's languages (á é í ó ú ñ ç ã õ …).

**Proposal.** A user font library in `<app folder>/fonts/<family>/`, filled from _Themes → Add font…_.
Main parses each file: family and style names, embedding permission, `hhea` metrics → `lineRatio`
automatically, and coverage of the characters above; it refuses with a clear reason. The registry becomes
bundled + user fonts; the theme editor lists both; user themes may name a user font.

**Impact.** Core (registry from data, manifest validation against the merged list), main (import and
validation, the app protocol serves user fonts from an allow-list, PDF and HTML `@font-face`, DOCX
embedding), renderer (font picker, import), project/theme zip (fonts that user themes use). Spike first: a
font-table parser (pdf-lib's fontkit may already be available) and Word's embedding of a user TTF. ATS: no
impact (text stays text). **L.**

## 8. Custom rating icons (a tooth for a dentist…)

**Status.** ✅ Done 2026-12-20 (ADR 0024), as proposed: style _Your own icon_, library in `<userData>/icons/`,
SVG reduced to generated M/L/C/Z path data (outline-only icons refused with a reason), unit names per language
in the alt text, half = left half, per theme or per variant, carried by theme and project zips. Pure-TypeScript
rasterizer for Word (IoU 0.97–0.997 against Chromium in the spike). `use`, nested `svg`, text and strokes are
not drawn.

**Today.** Styles `stars`, `dots`, `bars`, `text`, `hidden` (`RATING_STYLES`). Values from 0 to the item's
`max`, in **half steps** — 1, 2.5, 4.5 already work. Graphics are inline SVG in HTML/PDF
(`rating-graphics.ts`) and PNG drawn in pure TypeScript for Word (`rating-raster.ts`), each with alt text
such as "4,5 de 5 estrellas".

**Proposal.**

- New style **icon** plus an icon library (D7): _Add icon…_ takes a **single-colour SVG**. Main sanitizes it
  — keeps only shapes (`path`, `circle`, `rect`, `polygon`) converted to path data, drops scripts, styles,
  links and gradients — and normalizes the `viewBox`. The user gives the unit name per language ("muelas",
  "dentes", "teeth") for the alt text.
- Colours come from the theme (`star` / `starEmpty` tokens), so the icon fits every theme. A half is the
  left half filled (clip path), exactly like the stars.
- Choose it per variant (_Rating style → Icon → tooth_) or as a theme's default.
- Precision stays in half steps; finer steps (quarters) would be a separate change to the rating model.

**Impact.** Core: style union and schema (additive, with a migration if the stored variant changes), HTML
graphic, **DOCX rasterizer for arbitrary paths** (flatten curves, fill with supersampling — the biggest
piece), ATS rule that treats `icon` as a graphic. Main: import and sanitizing, storage, zip. Renderer:
pickers and import. No icons are bundled: the user brings their own (e.g. from openly licensed sets such as
Tabler, MIT, or Material Symbols, Apache 2.0). **L.**

**Docs.** USER_GUIDE "Use your own rating icon" (prepare a one-colour SVG, add it, name its unit, choose it,
check the preview and the Word file).

## 9. Back to the home screen with a CV loaded

**Status.** Approved by the user (2026-12-19) as proposed below. ✅ Done 2026-12-19 (ADR 0019): Home is the first
nav entry and File → Home; the brand did not become a second Home link (one control is enough).

**Today.** `App.tsx` shows `WelcomeScreen` only while `phase !== 'ready'`; once a project is open there is
no way back. Settings has _Import another file_ but not "start a new CV".

**Proposal (UX).**

- **Home** as the first entry of the side navigation (the "CV Builder" brand becomes the Home link), plus
  **File → Home** in the native menu. Not hidden inside Settings: it is navigation, not a setting.
- With a project open, Home shows: **Continue with your CV** (primary; name and last saved time), _Import
  another file_, _Start a new empty CV_, language and appearance (#1), _Repeat tutorial_ (#10).
- Import and start empty **replace** the current project: a confirmation says so and that a backup is made
  first (already true: backups before imports and "start empty", ADR 0014), with _Undo_ via Settings →
  Backups.

**Impact.** Renderer (Home screen built from the welcome screen, navigation, confirm dialog), native menu
item, E2E (`nav-home`). **M.**

## 10. First-run wizard and tour, repeatable

**Status.** ✅ Done 2026-12-19 (ADR 0019): setup step on first run, tour offer, 11-step tour, repeat from Home,
Settings and Help → Tutorial; the native menu follows the interface language.

**Proposal.**

- **First run**: the home screen becomes step 1 of a short wizard — ① language (pre-selected from the OS)
  and appearance, applied instantly to the **whole app**; ② start: import a file or start empty; then ③ an
  optional **guided tour** of 6–8 highlights: content language and translations, sections and fields,
  variants, themes, export (single file, batch, properties), ATS review. Skip at any step; _Don't show
  again_; progress dots.
- **Repeat**: Settings → _Repeat tutorial_, the Home screen, and **Help → Tutorial** (D8).
- Own lightweight component (no new dependency): steps point at existing elements through `data-tour`
  attributes; focus is trapped in the bubble; `Esc` closes; every text in es/pt/en.
- "The whole app" includes the **native menu**, whose labels are hard-coded in English today
  (`src/main/menu.ts`), and the titles of native open/save dialogs: main gets a small translation table and
  rebuilds the menu when the language changes (needs #1's main-owned preferences).

**Impact.** Renderer (wizard, tour overlay, `data-tour` anchors, i18n), main (menu localization, Help
item, preferences), E2E: every test starts with a fresh profile, so the launch helper must **disable the
tour** (new env var, documented in CLAUDE.md), plus E2E for the tour itself (open, step, skip, repeat).
**M–L.**

## 11. CLAUDE.md, USER_GUIDE.md, README.md

Part of each item's definition of done, not a separate task. Known edits:

- **CLAUDE.md**: pointer to this backlog instead of `PLAN.md` (#4); privacy rule without the file name
  (#5); new and renamed env vars (#5, #10).
- **USER_GUIDE.md**: appearance and language (#1–2), Home (#9), tutorial (#10), export tabs (#3), add a
  theme (#6), add a font and its requirements (#7), custom rating icons (#8).
- **README.md**: features list, docs table (#4), status line without `PLAN.md`.
- Skills: `phase-workflow` (backlog), `theme-authoring` (user fonts and icons), `write-tests` (tour switch,
  new test ids), `review` (privacy wording).
- Once #12 is done, every user-facing change updates the three languages of README and USER_GUIDE.

## 12. README and user guide in English, Spanish (Mexico) and Portuguese (Brazil)

**Status.** ✅ Done 2026-12-20 (ADR 0026) for the README (the user guide becomes the manual, D21): three files,
a _Limitations and warnings_ section (macOS never tested, among others) at the owner's request, a drift-guard
test, and the Spanish interface moved to Mexican forms throughout (D10).

**Request.** Whoever opens the README or the user guide reads it in their language; everything else
(CREATING_THEMES, EXTENDING_THE_SCHEMA, PACKAGING, COMPATIBILITY, ADRs, CLAUDE.md, skills) stays in English.

**Proposal.**

- Files: `README.md` (English, the one GitHub shows), `README.es-MX.md`, `README.pt-BR.md`;
  `docs/USER_GUIDE.md`, `docs/USER_GUIDE.es-MX.md`, `docs/USER_GUIDE.pt-BR.md`. A language line at the top
  of each: _English · Español (México) · Português (Brasil)_.
- Wording: every button or screen named in a guide uses the **exact label the app shows** in that language
  (from `es.json` / `pt.json`), so the reader can find it. The UI already uses Latin-American Spanish
  ("archivo") and Brazilian Portuguese ("arquivo", "você", "aplicativo") (D10).
- Mexican Spanish and Brazilian Portuguese conventions: "computadora", "dar clic"; "tela", "baixar".
  Technical names stay as the app shows them (PDF, DOCX, ATS, JSON Resume).
- Drift guard: a unit test checks that the three versions of each document have the same heading
  structure and the same links and images, so a section added in one language cannot be forgotten in the
  others. It runs in `npm run verify`.
- CLAUDE.md: the "docs in English" rule gets this exception, and "a user-facing change updates the three
  versions" joins the definition of done; the `phase-workflow` docs step and the `review` skill check it.
- Optional, later: ship the guide inside the app (Help → User guide opens it offline in the UI language).

**Impact.** Docs, one unit test, CLAUDE.md and two skills. No app code. Do it last (see the order above).
**M.**

## 13. Open-source licence

**Status.** ✅ Done 2026-12-19 (ADR 0017): MIT held by "CV Builder contributors"; generated
`THIRD_PARTY_NOTICES.md` checked by `verify`; licence allow-list in `check:compat`; both texts shipped and shown in
Settings → About. Publishing itself is the owner's step (ADR 0017 lists it): a new repository from one squashed
commit, after switching to the GitHub no-reply e-mail — that also drops the fragment found in package 1.

**Today.** `package.json` says `"license": "UNLICENSED"` and there is no `LICENSE` file, so by default nobody
may reuse the code. The repository has a GitHub remote; whether it is public is the user's call, and a
licence matters only once it is.

**Can it be MIT?** Yes. Everything that ships is permissively licensed (checked 2026-12-19): almost all MIT
(React, docx, pdf-lib, zod, i18next, zustand, Radix, dnd-kit, Electron…), `pdfjs-dist` Apache-2.0, `jszip`
dual MIT / GPL-3.0 (we take MIT), `pako` MIT + Zlib, `tslib` 0BSD. The bundled fonts are SIL OFL 1.1: they
may ship inside MIT software if their licence text stays next to them (already true) and they are not sold
on their own. Electron already ships Chromium's third-party notices (`LICENSES.chromium.html`). No
dependency forces a copyleft licence on the project (D11).

**Proposal.**

- `LICENSE` at the root (MIT text, holder per D12), `"license": "MIT"` in `package.json`, a _Licence_
  section in the README (and its translations, #12), and the licence file inside the installed app.
- `THIRD_PARTY_NOTICES.md`, generated by a script from the packages the app really ships (the same
  dependency closure `check:compat` already computes) plus the fonts; shipped with the app and shown in
  Settings → About.
- `check:compat` fails when a shipped package has a licence outside an allow-list (MIT, ISC, BSD, Apache-2.0,
  0BSD, Zlib, OFL-1.1, or a dual licence that includes one of them), so a future copyleft dependency cannot
  slip in.
- **Publishing readiness** (only if the repository goes public):
  - `npm run check:privacy -- --history` scans every file version of every commit and every commit message
    for the private values (prepared together with the new privacy check, #5). First run on 2026-12-19:
    759 file versions and 64 commit messages, **clean**.
  - Every commit carries the author's personal e-mail (not a GitHub no-reply address), visible to anyone
    once the repository is public (D13). Going forward: `git config user.email` set to the no-reply
    address GitHub shows in its e-mail settings. For the existing 64 commits: rewrite the author with
    `git filter-repo --mailmap` and force-push (only the user can do it; Claude's rules forbid force
    pushes), or start the public repository from a single squashed commit.
  - The git-ignored private files (seed, `reference/`, the brief) never entered the history (the history scan
    confirms it); `.claude/` (skills, hooks, settings) contains no private data and may be public.
- Optional: `CONTRIBUTING.md` and issue templates, only if outside contributions are wanted.

**Impact.** Docs, package metadata, electron-builder `extraResources`, a notices script, a licence rule in
`check:compat`, an About entry. No app logic. **S–M.**

## 14. Starter kit: example JSON, a guide and an AI prompt

**Status.** ✅ Done 2026-12-19 (ADR 0023), as proposed; one trilingual master example reduced per language.

**Request** (2026-12-19). Next to _Import JSON file…_ on the welcome screen, a link that downloads a zip with
an example JSON and a README in the interface language explaining how to fill it in, plus a prompt to use
with an AI so a CV the user already has (PDF or Word) can be turned into that JSON and imported.

**Today.** The welcome screen says "A CV Builder seed or project file, or a JSON Resume file": correct, but a new
user knows none of these formats. The import validates and reports errors, but nothing shows what a valid file
looks like. The fictitious `fixtures/cv-fixture.json` is a test fixture, not a teaching example.

**Proposal.**

- **Kit contents** (`cv-builder-starter-<lang>.zip`), one per interface language, all fictitious:
  - `cv-example.json` — a short, complete example in the seed format (D14): every kind of section the app knows
    (summary, skills with ratings, experience, education, certifications, languages…), texts in the chosen
    language plus a second one, comments replaced by a field-by-field explanation in the README (JSON has no
    comments).
  - `README.md` — what each field means, date formats (`2024`, `2024-03`, an empty end = "current"), ratings
    (0–5 in halves), how to add a language, what is optional, and how to import; also that CV Builder
    projects and JSON Resume files import too.
  - `AI-PROMPT.md` — a ready-to-paste prompt: "attach your CV (PDF or Word) and this example; return only JSON
    with exactly these keys; never invent data; leave unknown fields empty; dates as yyyy or yyyy-mm…". It
    ends with how to check the result (import it; the app lists what is wrong).
  - A **privacy note** in the README and the prompt: using an online AI means sending your CV to that service
    — the app itself sends nothing; remove what you do not want to share.
- **Where**: a _Download an example (zip)_ link beside _Import JSON file…_ on the welcome screen and on Home's
  _Start from another CV_; it uses the language chosen in step 1 of the first run.
- **How**: the kit files are bundled resources (`extraResources`); main builds the zip with jszip (already a
  dependency) and offers the save dialog (in tests, `CV_BUILDER_E2E_EXPORT_DIR`).
- **Kept honest by tests**: a unit test imports every language's `cv-example.json` through the real import
  path (migration + validation) and checks no field is lost, so a schema change cannot leave a broken example;
  E2E downloads the kit and checks the three files; `check:privacy` covers the kit like any versioned file.

**Impact.** Resources (3 × 3 files), a main handler (zip + save), a link on two screens, i18n, tests, USER_GUIDE.
No change to the import itself. **M.**

## 15. Help tips on technical terms

**Status.** ✅ Done 2026-12-19 (ADR 0023): 13 topics, toggletips, glossary in the USER_GUIDE.

**Request** (2026-12-19). Help next to technical or unusual terms — "What the parser sees", "ATS review" and
others — so the user understands what they are and why they are there.

**Today.** Some panels have a one-line hint once opened (the parser view, metadata), but the terms themselves
("parser", "ATS", "JSON Resume", "metadata"…) are never explained, and labels in tabs and selects have no room
for it.

**Proposal.**

- A **`HelpTip` component** (D15): a small "?" button right after the term; click, Enter or Space opens a short
  explanation (1–3 sentences: what it is and why it matters for a CV), Escape or a click outside closes it.
  Accessible name "Help: <term>", the text announced when it opens; nothing depends on hover.
- **Where** (first inventory, to confirm while building): Export — _What the parser sees_, _ATS review_,
  _ATS text_, _JSON Resume_, _JSON (CV Builder)_, file metadata (title, subject, keywords, custom
  properties), file-name placeholders; Editor — content language and _main_ language, translation status;
  Variants — _Target role_, _Offer_ (matching), _Compare_, limits; Themes — _metric-compatible_ fonts
  ("≈ Arial"), rating style, contrast warnings; Settings — backups and the project zip.
- **Texts** in es/pt/en, written for someone applying for jobs, not for developers ("An ATS — applicant
  tracking system — is the software many companies use to read CVs before a person does…"). A short glossary
  with the same definitions goes into the USER_GUIDE.
- **Tests**: every help key exists in the three languages (the existing locale parity test), E2E opens a tip
  with the keyboard and reads it, and the tips do not change the layout tests' measurements.

**Impact.** One renderer component, i18n texts, small edits on four screens, USER_GUIDE glossary. **M.**

## 16. Help tip cut off at the edge of a panel (bug in item 15)

**Status.** ✅ Done 2026-12-20 (ADR 0025), as proposed (popover + anchor positioning; no fallback needed). The
new E2E also found the editor, Themes and Variants columns crushed at the smallest window (the form ~70 px
wide): their columns now give way.

**Reported** (2026-12-20, with a screenshot). In Export → _ATS review_, the explanation of the "?" next to
the panel's hint is cut off on the right: the user has to scroll the panel sideways to read it.

**Cause.** The bubble is positioned under its button and grows to the **right** (`left: 0`, up to 320 px wide).
It lives inside the side panel, which scrolls (`overflow: auto`); a "?" near the panel's right edge therefore
makes the bubble overflow, and the panel clips it and grows a horizontal scroll bar. Any of the 13 tips in a
narrow or scrolling container can do the same (the side panels of Export, Variants and Themes, the window at
its minimum width of 1024 px).

**Proposal.**

- Show the bubble outside the panel's clipping (D16): in the top layer (`popover="manual"`, opened and closed
  by the existing button logic), placed against the "?" with CSS anchor positioning and fallbacks that flip it
  to the left or above when it does not fit. Electron's Chromium supports both; a short spike confirms that the
  text is still announced by screen readers (the live region) and that the position follows when the panel
  scrolls. Fallback: compute the position on open and on scroll/resize, clamped to the window.
- Keep everything else: click/Enter/Space to open, Escape or a click outside to close, focus stays on "?".
- **Tests**: an E2E opens every tip at the minimum window size and checks that the bubble lies entirely inside
  the window and that no panel gained a horizontal scroll bar; the existing keyboard test stays.

**Impact.** The `HelpTip` component and its CSS, one E2E. **S.**

## 17. CV preview in its own window, kept in sync

**Status.** ✅ Done 2026-12-20 (ADR 0025), as proposed. The window follows its screen's later changes too (another
compared variant, Export's language); the preview window gets only three bridge functions and main gates IPC
by window. Changed after delivery at the user's request (2026-12-20): the window has **no zoom or magnifier** —
its zoom ran away — and its pages always fit its width; both stay in the docked previews.

**Request** (2026-12-20). An option to open the CV preview in a separate window — with zoom in, zoom out and
the magnifier — to see it better (for example on a second screen), while it keeps following the changes. The
preview appears in several places; _Variants → Compare_ shows two documents.

**Today.** `PreviewPane` is used in the editor, Themes, Export, Variants and twice in _Compare_. Each pane asks
main for a PDF (`preview:render`) with the document **as it is in the renderer** — unsaved edits and the
theme editor's unsaved draft included — and draws it with pdf.js, with zoom and the magnifier. There is one
window; the security baseline (sandbox, CSP, IPC accepted only from the app's own frame) assumes that.

**Proposal.**

- A **"Open in window"** button in every preview's toolbar (and View → _Preview in window_, Ctrl+Shift+P).
  One preview window, reused: opening it again brings it to the front and switches what it shows.
- **What it shows** (D17): from the editor, Themes and Export, the active variant in the language shown in
  that screen; from _Compare_, both variants side by side, as in the tab. The title says what it shows
  ("General · es — CV Builder").
- **In sync**: the main window sends main a small "preview request" (document, variant, language, theme
  draft) whenever its preview would re-render — the same debounce — and main forwards it to the preview
  window, which renders it through the existing `preview:render` path. So unsaved edits and theme drafts show
  at once, and nothing is read from disk. When no project is open the window says so.
- **Same tools**: the window reuses `PreviewPane` (zoom −/+/fit, the magnifier, pages), with the zoom
  remembered separately from the docked preview. It opens on the screen where it was last closed (size and
  position remembered), follows light/dark appearance, and closes with the app.
- **Security**: the same baseline as the main window (sandbox, context isolation, CSP, no remote content). It
  loads the app's own page in a "preview" mode and gets only what it needs from the bridge (preview requests
  and `renderPreview`); the IPC registrar accepts that second window explicitly, nothing else.
- **Tests**: E2E opens the window, edits a field in the main window and sees the new text in the window's
  PDF; opens it from _Compare_ and finds two documents; zoom and the magnifier work there; the bridge key list
  of the preview window is checked like the main one's; closing the app closes it.

**Impact.** Main (second window, relay, bounds, menu entry), preload/contract (two small channels), renderer
(preview-only mode, toolbar button, compare layout), i18n, USER_GUIDE and the tour's preview step. **M–L.**

## 18. Illustrated user manual in the app (Spanish, Portuguese, English)

**Status.** ✅ Done 2026-12-20 (ADR 0027), as proposed: nine chapters × three languages, 14 generated pictures per
language (≈ 0.95 MB), three videos recorded for a GitHub release (not yet published: `videos.json` has no
`baseUrl`), a manual window from Home, the welcome screen and Help → User Manual (F1), the `manual-upkeep` skill.
`docs/USER_GUIDE.md` was removed (the manual replaces it). Videos are not watchable from the app until the user
publishes a release.

**Request** (2026-12-20). A user manual in the app's languages that explains, step by step, how to use every
feature, with screenshots (arrows and coloured frames that point at the action or the change) and videos. It
opens in its own window from a link or button on Home. Short, easy to read, engaging and concise. A skill keeps
it up to date with every change. Pictures and videos must not make the app heavy, and the manual goes to
GitHub too.

**Today.** `docs/USER_GUIDE.md` is English text without pictures, outside the app. The app teaches through the
11-step tour (#10), the "?" tips (#15) and the starter kit (#14).

**Proposal.**

- **Content**: about ten short chapters, one per task — first start and importing (starter kit), editing and
  languages, variants (compare, job offer), themes (fonts, rating icons), the preview window (#17), exporting
  (one file, batches, ATS review, what the parser sees, inspecting a file), backups and moving to another
  computer, privacy. Each chapter: one sentence on what you get, 3–6 numbered steps, one or two annotated
  screenshots, at most one video; about two minutes of reading. Button names are the app's exact labels in
  that language (checked by a test, like the starter kit's guide).
- **Sources**: Markdown pages per language (`docs/manual/<lang>/`), readable on GitHub as they are, plus one
  capture script per chapter that says which screen to open, what to click and which elements to frame or
  point at (by `data-testid`).
- **Pictures** (D18, D19): the capture script runs the built app with a temporary profile and the fictitious
  fixture, in each language, at a fixed size and scale; it draws the frames and arrows over the real elements
  (an overlay injected for the shot) and saves WebP. Light appearance by default; the colour of the frames is
  checked for contrast in both appearances.
- **Videos** (D20): the same scripts record the few main tasks with Playwright's video recording, with a
  visible pointer and click marks added for the recording. They are uploaded as release assets; the manual
  links them from a poster image.
- **In the app**: a **User manual** button on Home (and Help → _User manual_, F1) opens the manual in its own
  window — the window plumbing of #17, same security baseline, local content only — in the interface language,
  with a chapter list, search within the page and previous/next. External links (videos) open in the browser.
  The pages are rendered from the same Markdown (a small, vetted Markdown library or a build step; the spike
  decides) and the images come from the app's own files.
- **Weight**: WebP and a size budget per language (D19); videos outside the installer and outside git (D20).
  Pictures are regenerated only when their screen changed, so git history grows slowly.
- **Kept current**: a new skill, `manual-upkeep`, that every user-facing change runs (referenced from
  `phase-workflow`'s docs step): find the chapters that show what changed (by the test ids their scripts use),
  update the steps in the three languages, re-run their captures, check labels, budget and privacy, and say
  which videos need a new recording. A unit test fails when a label in the manual no longer exists in the app,
  a chapter is missing in a language, a picture is missing, or the budget is exceeded.
- **Privacy**: only the fixture ever appears; the capture script refuses to run with any other project, and the
  skill forbids hand-made screenshots (the privacy check reads text, not pictures).
- **Tests**: E2E opens the manual from Home and from the Help menu, in two languages, follows a chapter link
  and checks that its pictures load; the label/structure/budget test above runs in `npm run verify`.

**Spike first**: Playwright's video recording with the Electron app (size of a 30-second clip at 1280 × 800),
WebP encoding through Chromium, a stable overlay for arrows and frames, and how the chosen Markdown renderer
fits the CSP.

**Impact.** Docs (≈ 10 chapters × 3 languages), capture scripts, a manual window and Home/Help entries (main,
preload, renderer), a test, a skill, release steps for the videos. **L.**

## 19. Check what the computer needs before it fails

**Status.** ✅ Done 2026-12-21 (ADR 0028), as proposed: Windows installer stops before Windows 10 in the system's
language, macOS minimum 13 Ventura (Electron 45's own list), startup checks (data folder, app files, free space)
with localized dialogs and official links, a developer preflight for Node and npm, _System requirements_ in the
READMEs and the manual. Nothing about Node or environment variables for end users: the app carries its own runtime.

**Request** (2026-12-21). If someone receives the installer, the app should first check that their computer has what
it needs — the user mentioned Node and environment variables — and otherwise say what is missing, with official
links to install it, in the OS language (Spanish, Portuguese, else English).

**Today.** The packaged app bundles Electron, which **includes its own Node.js and Chromium**: the person who installs
CV Builder needs no Node, no npm and no environment variables (those are only for building it from source, where
`package.json` asks for Node ≥ 22.12). What can still go wrong for a user: Windows older than 10, an old macOS or a
Mac of another processor, a Linux AppImage without FUSE, a data folder that cannot be written, a full disk. Today
those end in an installer or OS error, or in a crash, with no guidance.

**Proposal** (D22, D23).

- **Before installing — the installer and the OS**: the Windows installer refuses Windows versions Electron no
  longer supports with a message in the OS language; the macOS app declares its minimum macOS version, so macOS
  shows its own message; the Linux `.deb`/`.rpm` declare their libraries, and the guide explains FUSE for the
  AppImage with the distribution's official instructions. The minimum versions are taken from Electron's release
  notes during the package (spike).
- **When the app starts — what can fail after launch**: data folder writable, some free disk space, the app's own
  files present (themes, fonts, the manual). If something fails, one window in the OS language says what and how to
  fix it (with official links where there is one), instead of a blank window or a crash.
- **For people building from source**: `npm ci`/`npm run dev` first check Node and npm against `engines` and print
  what to install, with the official links (nodejs.org) and how to check the `PATH`, in the OS language.
- **Docs**: a _System requirements_ section in the three READMEs and the manual's first chapter — what the app needs,
  and that nothing else has to be installed.
- **Tests**: unit tests for the language choice and each check (fake folders, fake free space); E2E starting the app
  with a read-only data folder; the installer's version guard checked by reading the generated NSIS script.

**Impact.** electron-builder config (NSIS include, macOS minimum, Linux dependencies), a small startup check in main,
a developer preflight script, docs in three languages. **M.**

## 20. Starter kit: fill the JSON by hand, without an AI

**Status.** ✅ Done 2026-12-21: a _Without an AI_ section in the three kit guides (start empty in the
app, or fill the example in Visual Studio Code step by step), the five usual mistakes — the date and `status` ones
checked against the real import; the fifth is the certification `status` instead of a language code missing from
`locales`, which the import accepts — and how to read the import errors (`→ at experience[0].start`). Found in review:
the first wording of adding and removing items left an invalid file in two common cases, and "other languages are not
used" would have kept the example's texts in the user's project; both rewritten and checked against the importer. The old advice
to paste the file into an online JSON validator was replaced: that would send the CV to a third party.

**Request** (2026-12-21). The starter kit's README should explain how to fill the JSON by hand for people who cannot
use an AI assistant.

**Today.** The kit's `README.md` explains every field, the rules that avoid errors and the AI prompt, but not the
steps of doing it yourself.

**Proposal** (D24). A section _Without an AI_ in the three kit READMEs:

1. **Easiest**: in the app, _Start with an empty CV_ and type it in the editor — no JSON at all.
2. **Or edit the example**: copy `cv-example.json`, open it in a free editor that marks JSON mistakes (official link
   to Visual Studio Code; Notepad works but marks nothing), replace the texts field by field keeping the quotes,
   commas and brackets, delete the items you do not need, save as UTF-8, import. The five usual mistakes (a missing
   comma, a comma after the last item, straight quotes inside a text, a date not written `yyyy` or `yyyy-mm`, a
   language code that is not in `locales`) and what the app's import error tells you.

The existing test that checks the kit's guides name the app's buttons exactly covers the new text. **S.**

## 21. CV readiness score (gamified)

**Status.** ✅ Done 2026-12-21 (ADR 0029), as proposed: 17 criteria with fixed weights (content 65, format 35), a
ring on Home and in the editor's toolbar, a checklist dialog (next three steps with "+n %" and a button to the fix,
what is done, what does not count), notes at 50, 80 and 100 % shown once, a "Ready to send" badge, manual chapter 2
in three languages. Reading order and embedded fonts stay in Export → ATS review (they need the exported file).

**Request** (2026-12-21). When importing a CV or starting from zero, show what percentage of ATS criteria it meets, so
the user wants to reach 100 % — a gamified approach — with clear evaluation criteria.

**Today.** Export → _ATS review_ lists checks (reading order, columns, fonts, headings, dates, contact, length, links,
hidden text, translations) as ok / info / warning for the PDF just rendered. There is no overall figure, it is far
from the editor, and it does not look at missing content (an empty summary, experience without dates).

**Proposal** (D25).

- **A score from 0 to 100 %** for the active variant and language, computed in `src/core` from (a) content: name and
  contact, headline, summary, at least one dated experience with bullets, education, skills, every text translated
  in that language; (b) format: the ATS review's checks. Each criterion has a weight and a plain-language "how to get
  it" with a link to the field or screen that fixes it. The criteria and weights are listed in the manual, so the
  score is never a mystery.
- **Where**: a progress ring on Home and in the editor's top bar ("CV readiness 72 %"), opening a checklist: done,
  to do (next three first, "+8 %"), and what does not apply to this variant.
- **Gamified, not noisy**: milestones at 50, 80 and 100 % with a short message the first time each is reached; a
  badge "Ready to send" at 100 %; the score never blocks anything. Words are honest: _readiness_, not a promise that
  an ATS will pass the CV.
- **Tests**: unit tests per criterion and weight (fixture and variations), the ring and checklist in E2E, the three
  languages, a picture and a section in the manual.

**Impact.** Core (score), renderer (ring, checklist, milestones), i18n, manual (`manual-upkeep`). **M–L.**

## 22. Remove unused dependencies, code and Markdown

**Status.** ✅ Done 2026-12-21. knip (once, through npx, with a temporary configuration naming electron-vite's
entries) found: `radix-ui` never imported (removed, with its 69 packages); dead code — `FORMAT_MIME`,
`isLocaleCode`, `textIn`, `sameInAll`, `sortDateField`, unused re-exports and five unused types (removed). Kept on
purpose: `translation-provider.ts` (the documented extension point of ADR 0006), `KNOWN_SECTION_ROLES` (the
reference list EXTENDING_THE_SCHEMA points to), `pixelmatch` (loaded by URL in the visual test) and exports used
inside their own module. Every versioned Markdown file is linked from somewhere; none removed. COMPATIBILITY.md
no longer lists libraries the project does not have. Not added to `verify`: knip needs a hand-written entry list
here and reports intentional exports. Found in review: a type's `@deprecated` comment left behind would have marked
`BUNDLED_FONTS` deprecated (lint error), and a skill pointed at a script path that does not exist; both fixed.

**Request** (2026-12-21). Remove dependencies and Markdown files that are no longer used.

**Proposal** (D26). Run knip once through npx (unused files, exports and dependencies), check each finding by hand,
remove what is really unused, regenerate `THIRD_PARTY_NOTICES.md`, and list Markdown files nothing links to (the
docs table, CLAUDE.md, skills) for removal. Nothing that the build, the tests, the scripts or the skills use. `verify`
green and the packaged app tested afterwards. **S.**

## 23. A summary for the GitHub "About" box

**Status.** ✅ Done 2026-12-21: the texts below, for the user to paste when publishing (ADR 0017). Spanish
(264 characters) and Portuguese (269) versions for the user's own profiles:

- _es_: App de escritorio sin conexión para guardar tu CV como datos estructurados en varios idiomas (es/pt/en) y exportarlo a PDF etiquetado, Word, HTML, Markdown, texto ATS o JSON Resume — con varios diseños, variantes por postulación y revisión ATS. Sin cuenta ni nube.
- _pt_: Aplicativo de desktop sem internet para guardar seu currículo como dados estruturados em vários idiomas (es/pt/en) e exportá-lo em PDF com tags, Word, HTML, Markdown, texto ATS ou JSON Resume — com vários layouts, variantes por vaga e revisão ATS. Sem conta, sem nuvem.

**Request** (2026-12-21). A summary of CV Builder for the repository's _About_ section.

**Proposal** (D27). For the user to paste when publishing (ADR 0017):

- **Description** (English, 247 characters): _Offline desktop app to keep your CV as structured, multilingual data
  (es/pt/en) and export it as tagged PDF, Word, HTML, Markdown, ATS text or JSON Resume — in several designs, tailored
  per job with variants, with ATS checks. No account, no cloud._
- **Topics**: `cv`, `resume`, `resume-builder`, `cv-generator`, `ats`, `electron`, `react`, `typescript`, `offline-first`,
  `multilingual`, `pdf`, `docx`, `json-resume`, `privacy`.
- Website: empty until there is a download page. Spanish and Portuguese versions of the description for the user's
  other profiles. **S.**

## 24. Manual videos that play without downloading (MP4)

**Status.** ✅ Done 2026-12-22 (ADR 0030), as proposed: nine MP4 files (3.4 MB in all, against 25 MB of WebM),
versioned in `docs/manual/videos/` and played inside the manual window. The app's protocol needed the `stream`
privilege and byte ranges for the videos to play and to seek. No GitHub Pages fallback was needed.

**Request** (2026-12-22). Convert the manual's videos to MP4 so they play without being downloaded; for v0.1.1.

**Today.** `npm run manual:videos` records WebM files (Playwright's format). They are attached to the GitHub release,
and the manual's _Watch the video_ button opens that address in the browser. GitHub serves release files as
downloads (`application/octet-stream`, checked 2026-12-22), so the browser saves the file instead of playing it,
and the Windows 10 player does not always open WebM.

**Note.** MP4 alone does not stop the download: any file attached to a release is served as a download. Playing
needs a place that serves the video for viewing.

**Proposal** (D28).

- Convert each recording to MP4 (H.264, no audio, `+faststart`) after recording, with ffmpeg (a developer tool;
  users need nothing). Keep the file names (`<lang>-<video>.mp4`).
- Play them **inside the manual window**: bundle the MP4 files as app resources and show them with a `<video>`
  element under the chapter, served by the app's own protocol — no network, no browser, nothing to configure, and
  the CSP keeps forbidding remote content (ADR 0005). `RENDERER_VITE_MANUAL_VIDEOS_URL` and the release upload of
  videos are then no longer needed.
- Spike first: sizes of the nine MP4 files and of the installer; if the installer grows too much, fall back to
  GitHub Pages (the address of the user's site, again kept in `.env.local`), where the browser plays them.
- Tests: the video element plays (E2E: `readyState`, duration), the manual test lists the videos; ADR 0027 updated.

**Impact.** Video script, manual window, packaging (resources), ADR 0027, manual and READMEs. **M.**

## 25. No SmartScreen warning, the legal way

**Request** (2026-12-22). Avoid the SmartScreen warning that appears when the installer is opened, legally.

**Today.** The installers are not signed. Windows SmartScreen shows "Windows protected your PC" until the user
clicks _More info → Run anyway_; the READMEs and the release notes say so.

**What decides the warning** (to confirm in the spike). SmartScreen trusts files by the reputation of the signature
behind them. The legitimate way is to sign the installers with a code-signing certificate issued to a verified
identity, and let reputation build up with downloads; tricks that hide the file from SmartScreen are not an option.

**Proposal** (D29). A spike, before any purchase, that answers for the user's country:

- **Microsoft's cloud signing service** (pay-per-month, identity validated by Microsoft; electron-builder can call
  it): is it available to an individual there, what does it cost, how long does validation take?
- **A certificate from a certification authority** (OV; keys on a hardware token or a cloud HSM, as required since
  2023): price, and how electron-builder signs with it on Windows (`CSC_LINK` / a signing hook).
- **Microsoft Store** (the Store signs what it distributes): cost of a developer account and what changes for
  users (Store installs, updates).
- Free signing offered to open-source projects usually requires builds on a trusted CI, which this project does not
  use (no remote CI); noted, not proposed.

Then: configure signing in `electron-builder.yml` without any secret in the repository (environment variables or
the signing service's login), sign both installers and the portable executable, verify the signature
(`Get-AuthenticodeSignature`), update `docs/PACKAGING.md`, the READMEs' limitations and the release-notes template.

**Impact.** Build config and docs; cost and identity check on the user's side. **M** (plus waiting for validation).

**Status.** ⏸ On hold (the user, 2026-12-22), to be decided in a later version. Research done on 2026-12-22 (web
sources; prices and conditions change — check them again before deciding):

- **Being open source does not make signing free by itself.** And even a signed installer (OV certificate or
  Microsoft's cloud signing) may still warn until its reputation builds up with downloads; only the Microsoft Store
  removes the warning at once (for Store installs).
- **Microsoft Store**: individual developer accounts are **free** (since 2025). An MSIX package is signed by the
  Store; an EXE/MSI submission must be signed by the developer with a CA-issued certificate (self-signed is
  rejected). Sources disagree on Store-managed updates for EXE/MSI.
- **SignPath Foundation**: **free** code signing for open-source projects (OSI licence, public repository, MFA,
  "Free code signing provided by SignPath.io, certificate by SignPath Foundation" in the release). The build must be
  fully automated on a CI connected to SignPath — against this project's "no remote CI" rule — and the publisher
  shown is SignPath Foundation, not the author.
- **Certum Open Source Code Signing**: a certificate in the developer's own name ("Open Source Developer …"),
  **≈ €69 a year** on the official shop (one page showed €359 for the set with card reader: check at checkout),
  issued in 1–5 days.
- **Azure Artifact Signing** (formerly Trusted Signing): **US$9.99 a month** (Basic, 5,000 signatures); whether an
  individual in the user's country can enrol was not confirmed.
- Recommendation when the item is resumed: Microsoft Store (free, no warning for Store installs) and, for direct
  downloads, Certum's open-source certificate.

Sources: signpath.org (terms), shop.certum.eu (Open Source Code Signing), azure.microsoft.com (Artifact Signing
pricing), blogs.windows.com (free developer registration, 2025-09-10), learn.microsoft.com (code signing options).

## 26. Manual: file properties, batch export and inspecting a file

**Status.** ✅ Done 2026-12-22 (ADR 0032): chapter 6 explains the file properties, batch export and _Inspect a file_ in
three languages, with two new pictures and three videos (exporting a PDF with a title made of placeholders, a batch,
inspecting the PDF). Videos are now placed by the chapter's own Markdown (a link to the video) instead of
`videos.json`. Found while capturing and fixed: the file chooser of _Inspect a file_ spoke the system's language, and its
PDF rows were not translated.

**Request** (2026-12-22). The export videos should show how to edit the file properties (metadata), and the manual
should explain it in that chapter; batch export and _Inspect a file_ should be explained too — text, pictures and
video.

**Today.** Chapter 6 shows exporting one file (with a picture and a video), the parser view and the ATS review; batch
export and _Inspect a file_ get one sentence each (batch has a picture), and the file properties appear only in
chapter 8 (privacy). The export video goes straight from the format to the button.

**Proposal** (D30). Three new sections in chapter 6, in the three languages and within its 450-word budget: _File
properties_ (what each one is, editing, back to the proposal, placeholders), _Batch_ (numbered steps) and _Inspect a
file_ (a picture of a PDF exported from the fixture, read back). One video per section (`videos.json`: a chapter maps
to a list), the current one extended to open step 3 and change a property. Tests: the manual test accepts lists, the
E2E plays each section's video.

**Impact.** Manual, capture and video scripts, `videos.json` shape, manual window. **M.**

## 27. Female voice-over in the manual videos

**Status.** ✅ Done 2026-12-22 (ADR 0033): Piper voices chosen by the owner by ear — `en_US-ljspeech-medium`,
`es_MX-claude-high`, `pt_BR-faber-medium` (Piper documents no female Brazilian voice; `faber` was the owner's choice) —
narrate every step of the five flows in three languages, with captions in every language that a _Captions_ button turns on
and off. Voice credits are in `THIRD_PARTY_NOTICES.md`.

**Request** (2026-12-22). The videos should have a female voice in each language guiding the steps; an improvement of
the `manual-upkeep` skill.

**Today.** The videos are silent: a drawn pointer and click marks only.

**Proposal** (D31).

- Each video in `shots.mjs` gets a narration line per step, in the three languages (versioned text, reviewed like
  the manual). Before recording, each line is synthesised; the recording waits for each line's length, so voice and
  pointer stay in step; ffmpeg lays the clips on the video (AAC, mono) — a few hundred KB more in all.
- The same lines become captions (WebVTT) shown by the manual's player, for people who cannot or prefer not to
  listen.
- Voice engine: a spike first (D31) — licence for redistribution, quality and offline use decide; no key or account
  in the repository.
- The `manual-upkeep` skill and ADR 0030 are updated: narration is written with the steps, and re-recording a flow
  re-synthesises its voice.

**Impact.** Video script, TTS tooling (developer side only), manual player, skill, ADR. **M–L.**

## 28. Responsive layout: no overlapping buttons

**Status.** ✅ Done 2026-12-22 (ADR 0031): proportional side columns in the editor, Variants, Themes and Export (the
grid used to give the form what was left: ~250 px at 1024), a fold button for the editor's side panel, rows that break onto the next line,
words broken only when they must be, one option per line in the batch, and `tests/e2e/responsive.spec.ts` checking every
screen at 1500, 1280 and 1024 px. All manual pictures re-captured.

**Request** (2026-12-22). At times a _Delete_ button falls out of the layout, under another element; the app should
adapt to changes of the window size.

**Today** (checked 2026-12-22 at 1024×640, the smallest window). The editor keeps three columns (sections, form,
preview); the form shrinks to about 250 px and scrolls sideways, and in _Section structure_ the field rows' _Delete_
and ✕ buttons overlap the inputs and labels next to them. Other screens passed the same automatic check at that size.

**Proposal** (D32). Fix the layout from the minimum window up: the side panel narrows and can be folded on smaller
widths, field rows wrap cleanly, and nothing scrolls sideways. An E2E check walks every screen at 1024, 1280 and
1600 px and fails on overlapping controls, clipped buttons or a page wider than the window (the scan used to find
this bug, made permanent). Pictures re-captured where the layout changed.

**Impact.** Renderer CSS (and maybe a fold button), E2E. **M.**

## 29. A loading screen while the app starts

**Status.** ✅ Done 2026-12-23 (ADR 0037). Measured: the app opens in 1.5–2 s, but the portable spent 16 s unpacking with
nothing on screen. It now shows a window with a moving bar, in the language of Windows, in under a second, and opens
in about 7 s. The app has its own loading screen, shown only when starting is slow.

**Request** (2026-12-23). After installing, or when opening the portable version, the app takes a while to appear; a
loading bar or animation should show that it is starting.

**Today.** The main window is created hidden and shown, maximized, when it is ready (`ready-to-show`). Until then
nothing is on screen. The portable executable also unpacks the whole app to a temporary folder at every start, before
the app itself can run.

**Proposal** (D33). Spike: time the cold start of the installed app and of the portable one (unpack vs. app start).
Then a splash window created first thing in `app.whenReady()` — frameless, centred, the app's name and an animated bar,
in the interface language, light or dark like the app, same security settings as every window — closed when the main
window shows (or when a startup problem from ADR 0028 is reported). For the portable's unpacking, the packager's splash
picture. E2E: the splash appears and goes away; the main window still opens maximized.

**Impact.** Main process, packaging config, docs. **M.**

## 30. Security skills: audit, remediation, pull-request review

**Status.** ✅ Done 2026-12-23 (ADR 0034): `security-audit` (threat model, checklist A–F, report template,
pull-request mode) and `security-fix` skills; `npm run security:scan` reads a branch's diff for red flags without
running it; `docs/security/` (index, advisories log) and `SECURITY.md`, linked from the READMEs.

**Request** (2026-12-23). A skill that audits the app's security and another that applies its recommendations, mapping
vulnerabilities in third-party packages so they can be upgraded with `deps-upgrade`. Even offline, the app must reject
corrupt or altered files with a clear message, and must never export documents that could carry malware (PDF, Word).
The repository is public: a pull request from someone else should be analysed for attempts to introduce
vulnerabilities. Written here, not downloaded.

**Today.** The security baseline is in ADR 0005 (Electron), ADR 0025 (IPC roles) and the `ipc-channel` skill; the
`review` skill checks security among other things. There is no audit procedure, no record of findings and no
pull-request review.

**Proposal** (D34). `.claude/skills/security-audit/` (threat model, checklist with the evidence to collect for each
point, report template with severity, a mode for a branch or pull request), `.claude/skills/security-fix/` (one finding
→ test that fails, fix, ADR when it is a decision; third-party advisories → `deps-upgrade`), and `docs/security/`
for the audit reports and a short `SECURITY.md` (how to report a problem). Trigger evals added.

**Impact.** Skills, docs. **M.**

## 31. Hardening from the first audit

**Status.** ✅ Done 2026-12-23 (ADR 0035). The first audit ([docs/security/audit-2026-12-23.md](security/audit-2026-12-23.md))
found 21 problems: 2 high, 4 medium, 10 low, 5 info, none critical. 19 are fixed, each with a test that failed first:

- limits on imported documents (nesting, items, 5 MB, also over IPC) and linear JSON Resume import;
- releases without the inspector fuse or test hooks, checked by `scripts/check-release.mjs`;
- one stylesheet policy for every theme, refusing remote content and hidden or added text;
- a bounded DOCX reader;
- links that stay one link, with only plain `mailto:` addresses;
- font routes that serve fonts only;
- errors without paths, never silent.

Two are accepted: a shared default name for JSON and JSON Resume, and an old match in the git history (the owner's
call). Idea for later: compare the rendered page with the PDF's text layer to catch hidden text any CSS could produce.

**Request** (2026-12-23). Same request as #30: what the first audit finds is fixed.

**Proposal** (D35). Run the new audit; fix each finding with a test that fails first. Expected areas (to be confirmed by
the audit): limits and type checks on every imported file, zip extraction (size, count, paths), fonts and icons
(format, size), themes (CSS that could reach outside the app), messages for each rejected file in three languages, and a
check that written PDFs and DOCX files contain no active content. Results in `docs/security/`.

**Impact.** Main (imports), core (exports), tests, i18n. **M–L.**

## 32. Confirm before acting, report when done

**Status.** ✅ Done 2026-12-23 (ADR 0036). One dialog of the app (native modal, Cancel first, Escape cancels) asks
before every export, batch export, deletion (item, section, field, language, variant, theme, font, icon), CV
replacement, backup restore and project-zip import. One notice at the bottom right says it worked, with **Undo** for
editor changes and **Show in folder** for exports. E2E for each kind; the export videos were re-recorded with the new
step.

**Request** (2026-12-23). Exporting should ask first whether to export, then say it worked; the same for other actions
such as deleting.

**Today.** Three actions use the browser's `confirm()` (deleting an item, a language, a theme); replacing the CV and
deleting a variant have their own inline confirmations; exports and the other deletions ask nothing; an export shows its
result in the export screen.

**Proposal** (D36). A shared confirmation dialog and notice, accessible (focus, Escape, the safe button first),
in three languages; every destructive or file-writing action listed in D36 goes through them; E2E for each kind; the
manual's pictures and videos re-recorded where a flow gains a step.

**Impact.** Renderer, i18n, manual (pictures, videos, narration). **M.**

## 33. Say that an update keeps your CVs

**Status.** ✅ Done 2026-12-23 (ADR 0038). The installer says which version it replaces and that the CVs stay, in the
language of Windows, and recommends cancelling over a newer version. The app says it once on the first start of
another version, the portable included. `npm run check:update` proves the data stays the same.

**Request** (2026-12-23). The installer, and the portable where it applies, should check whether an earlier version of
the app is already on the computer and tell the person that it will be replaced by the new one without affecting the
CVs or anything else they created. In the system's language; English when it is none of the three the app supports.

**Today.**

- **Installer.** The NSIS installer (`oneClick: false`, per user) finds the previous installation and quietly
  uninstalls it before copying the new one. It says nothing about it.
- **Data.** Nothing is lost: the CVs, themes, fonts, icons and backups live in the user's data folder
  (`%APPDATA%\CV Builder`), which neither installing nor uninstalling touches. The installer's own messages exist only
  for Windows older than 10 (`build/installer.nsh`, ADR 0028), in the system's language.
- **Portable.** It installs nothing and runs from wherever it is, but uses that same data folder. An installed app and
  a portable one therefore share the CVs.

**Proposal** (D37).

1. **Spike.** Where the installer can read the installed version: the uninstall entry electron-builder writes, with
   `DisplayVersion` and the install folder. Also whether `customInit` runs before electron-builder's own check for a
   running app.
2. **Installer** (`build/installer.nsh`), in the system's language like the Windows 10 message:
   - **An older version is found:** "CV Builder X is installed; it will be replaced by Y. Your CVs, themes, fonts and
     backups are kept." Continue or Cancel.
   - **The same version:** it is repaired.
   - **A newer version is installed:** a warning, with Cancel as the default.
   - A silent install continues and writes nothing to the screen.
3. **Portable / first start after an update.** Main records the version that last opened the data folder. When it
   changes, the welcome or home screen says once that the data from version X was kept. With the portable it also
   says that the data is shared with the installed app. Message in the interface language, or the system's.
4. **Tests.** A unit test for the language choice and the version comparison. A packaged check: install the previous
   release's installer, then the new one silently, and confirm the data folder is untouched. The PACKAGING steps
   cover the dialog by hand, since an interactive installer cannot be clicked from E2E.
5. **Docs.** README (install and update section, three languages), manual chapter 1, release notes.

**Impact.** Installer script, main (version marker), renderer (one notice), i18n, docs. **M.**

## 34. Build the installers with a current NSIS

**Status.** ✅ Done 2026-12-24 (ADR 0043). Proposed 2026-12-23 by the second security audit (SA-20261223-29); approved by the
user on 2026-12-24 for 0.1.3. The new set did not build as it is; a small hook, with an end date, calls its compiler
directly.

**Today.** electron-builder 26.18 builds the Windows installers and the portable with its own copy of NSIS 3.0.4.1.
CVE-2025-43715 and CVE-2023-37378 were fixed in 3.11 and 3.09. They matter only to an installer or uninstaller run
with more rights than the person has ([advisories](security/advisories.md)).

**Proposal.** `toolsets: { nsis: 1.2.1 }` (NSIS 3.12, marked beta by electron-builder), with the installer, the update
(`npm run check:update`), the uninstaller, the wizard and the portable tried again. If something fails, wait until
electron-builder makes it the default.

**Impact.** Build configuration, `build/installer.nsh`, `build/portable.nsi`. **S–M.**

## 35. An import error says which line to fix

**Status.** ✅ Done 2026-12-23 (ADR 0040), as proposed, for JSON files, JSON Resume, the project inside a zip, backups and the
app's own file at start.

**Request** (2026-12-23). When someone imports a CV and the app refuses it, for example because it is too large, it should
show which line and which part of the file is affected, so the person knows exactly what to change.

**Today.** "The file does not have the expected format" and one line in English with the schema's path. "The file is too
large" gives no size, no limit and no place.

**Proposal** (D38). Main finds the problems and their place in the text; the window says them in the interface language,
with _Copy details_. Starter kit guides and manual chapter 7 explain it. Tests: every kind of problem has a text in the
three languages, the place found agrees with `JSON.parse`, and hostile files are read in a moment.

**Impact.** Core (`src/core/import`), main (reading files, one clipboard channel), renderer, i18n, docs. **M.**

## 36. Say what an accepted file had that was not imported

**Status.** ✅ Done 2026-12-24 (ADR 0042). Proposed 2026-12-23, found while checking item 35; approved by the user on
2026-12-24 for 0.1.3. Two more kinds of loss were found on the way, and are told too: what a JSON Resume has and the app
cannot use, and a key written twice.

**Today.** The seed format takes keys it does not know and leaves them out: with `experiencia` instead of `experience`,
the file is accepted and the CV has no experience. Nothing says so. It has been like this since 0.1.0.

**Proposal.** After importing, the notice lists the keys that were not used, each with its line and, when one is close to
a known name, that name ("Did you mean `experience`?"). The file is still accepted, since people keep notes of their own in
it (`$comment`). The same for a JSON Resume.

**Impact.** `src/core/migrations`, `src/core/import`, the notice, i18n, manual chapter 7. **S–M.**

## 37. Linux, tested and packaged with Docker

**Status.** ✅ Done 2026-12-24 (ADR 0041), as recommended in D39.

**Request** (2026-12-24). Evaluate whether an Ubuntu image in Docker can run the app and its tests, and so build the Linux
version. Include an image without Node.js, to check that a person learns what is missing before installing or opening the
app; and link a recent video on installing Node.js on each system.

**Today.** `docs/PACKAGING.md` says the app was compiled in WSL2, without its E2E tests; the READMEs say Linux is not
published.

**Proposal** (D39). One command that tests, packages, installs and opens the app in containers that only get the versioned
files. People who install the app never need Node.js (the app brings its own), so the videos go where the READMEs explain
how to build it from source; the manual says that nothing else is needed.

**Impact.** `docker/linux`, `scripts/check-linux.mjs`, `electron-builder.yml` (dependencies, no AppImage), three CSS rules
for wider letters, tests, READMEs, manual chapter 1, `docs/PACKAGING.md`. **M.**

## 38. Do not leave a copy of the installer behind

**Status.** ✅ Done 2026-12-24, as proposed. Found while checking item 34; approved by the user the same day for 0.1.3.

**Today.** electron-builder's installer copies itself to `%LOCALAPPDATA%\cv-builder-updater\installer.exe`, so that an app
that updates itself downloads only the difference. CV Builder does not update itself. The 142 MB stay there, also after
uninstalling. It has been like this since 0.1.0, and electron-builder has no option for it.

**Proposal.** `build/installer.nsh` deletes that copy at the end of the installation, and the uninstaller deletes the ones that
earlier versions left. `npm run check:update` checks both.

**Impact.** `build/installer.nsh`, `scripts/check-update.mjs`. **S.**
