# ADR 0037 — A loading screen, and a portable that says it is opening

- **Status:** accepted
- **Date:** 2026-12-23
- **Backlog:** item 29 (version 0.1.2, branch `v0.1.2-splash`); decision D33 (accepted by the user 2026-12-23)

## Context

The owner saw nothing on screen for a while after opening the app, above all the portable, and asked for a loading bar
or animation. D33 proposed a splash window in the app, and the packager's picture while the portable unpacks.

## Measured (Windows 10, launch to visible window)

| Variant                                          | Something on screen  | The app     | File   |
| ------------------------------------------------ | -------------------- | ----------- | ------ |
| App already unpacked (what the installer leaves) | 1.6–2.1 s            | 1.6–2.1 s   | —      |
| Portable as before                               | 15.6–17.9 s          | 15.6–17.9 s | 130 MB |
| Portable, `splashImage`                          | behind other windows | 23–25 s     | 130 MB |
| Portable, `splashImage` + `useZip`               | behind other windows | 6.4–13.6 s  | 180 MB |
| **Portable, our script (zlib)**                  | **0.1–1 s**          | **7–12 s**  | 180 MB |

- **Almost all the portable's wait is unpacking**, before any code of the app can run.
- **`portable.splashImage` does not work here.** Its plugin (`BgImage`) draws a desktop background: the window exists,
  but stays behind every other window. It is also a still picture, the same for every language, and it closes 1.5 s
  before the app appears.

## Decision

- **The portable is built with our own NSIS script**, `build/portable.nsi`, through electron-builder's nsis target
  (`script` option, `electron-builder.portable.yml`). Its `portable` target cannot be customized. The script:
  - shows a small window with the app's icon, a sentence and a moving bar, in the language of Windows (Spanish,
    Portuguese, English otherwise);
  - keeps it until the app has a visible window (the message of a startup problem counts) or ends;
  - packs with zlib: 50 MB more to download once, half the wait at every start;
  - checks the free space first, and says so when the app cannot be unpacked or opened (an antivirus), instead of
    failing silently;
  - unpacks to a folder of its own for each run, and retries deleting it. Windows holds the `.exe` for a moment after
    the app ends, and a single attempt often left about 250 MB in the temporary folder.
- **The app has a loading screen** (`src/main/splash-window.ts`): frameless, 480 × 270, with the icon, the name and a
  moving bar (still for people who ask for less motion), in the interface language and appearance. It uses the shared
  window baseline, has no bridge, and its page may run no scripts.
  - It shows only when the main window takes longer than **1 s** once Electron is ready. On the computer
    measured that takes about 0.6 s, and showing it at once made it visible for 0.2–0.3 s: a flicker, not information.
  - It cannot be closed by hand (as the only window, that would quit the app), and it hides while a startup problem
    (ADR 0028) is shown.
  - The main window shows after 20 s even if its page never reports it is ready, so a loading screen always ends.

## Found in review

- The portable's window stayed 15 s when the app stopped on a startup problem or crashed, and a launch that failed
  ended without a word. Both now end at once, the second with a message. (The first only since 0.1.3: ADR 0043.)
- NSIS only reports a file it cannot open, not one it cannot finish writing, so the "disk full" message would not
  have shown: the space is now checked before unpacking.
- A window that cannot be closed cancels quitting the app: the loading screen goes away before quitting.

Checked by hand with builds made to fail: not enough space, an app that does not start, a data folder that cannot be
written, and the portable opened twice. Each shows its message or window, ends, and leaves nothing behind.

## Consequences

- `app.firstWindow()` in Playwright is the loading screen: tests and the manual's scripts wait for the main window
  (`mainPage(app)`). `CV_BUILDER_E2E_SLOW_START_MS` holds the main window back to test the loading screen.
- `build/portable.nsi` is ours to maintain. It uses electron-builder's `common.nsh`, `StdUtils` and defines, so an
  electron-builder upgrade must rebuild and open the portable (`docs/PACKAGING.md`).
- Item 33 (telling that an update keeps the CVs) can use the same script for the portable's message.
