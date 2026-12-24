# Audit checklist

For each point: **pass / finding / n/a**, with evidence (file:line, command output, or a test). The Electron points
follow Electron's own security checklist (electronjs.org, "Security" tutorial, read for Electron 45); the rest are this
app's own surface ([threat model](threat-model.md)).

## A. Electron baseline (ADR 0005)

| #   | Check                                                                                                                                                                                                    | Where                                                           |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| A1  | Every window uses `secureWebPreferences` (sandbox, contextIsolation, no nodeIntegration, webSecurity on, no experimental/Blink features, no webview).                                                    | `grep -rn "new BrowserWindow" src/main` → each one's options    |
| A2  | `app.enableSandbox()` runs before any window.                                                                                                                                                            | `src/main/index.ts`                                             |
| A3  | CSP: production header and meta forbid remote origins, eval and inline scripts; the print window's CSP has no scripts at all.                                                                            | `src/shared/csp.ts`, `RENDER_CSP` in `src/main/app-protocol.ts` |
| A4  | Every remote request is refused at the session (`onBeforeRequest`), in every session the app creates.                                                                                                    | `src/main/security.ts`                                          |
| A5  | Permission request and check handlers deny everything.                                                                                                                                                   | `src/main/security.ts`                                          |
| A6  | Navigation and new windows are blocked for every web contents (`will-navigate`, `setWindowOpenHandler`), including those created later.                                                                  | `src/main/security.ts` (`web-contents-created`)                 |
| A7  | `shell.openExternal` only through the checked helper (https, mailto), with URLs parsed — never `startsWith`; from pages, only the manual (IPC role, `openManualLinksInBrowser`) and only `MANUAL_LINKS`. | `grep -rn "openExternal\|setWindowOpenHandler" src`             |
| A8  | No `file://` pages; the custom protocol serves only files inside its roots (`resolveInside`), with `nosniff`.                                                                                            | `src/main/app-protocol.ts`, `src/main/path-guard.ts`            |
| A9  | Preloads expose one function per capability, never `ipcRenderer` or raw callbacks.                                                                                                                       | `src/preload/*`                                                 |
| A10 | Fuses of the release build match `electron-builder.yml`, inspector off; the bundle was built with test hooks off (ADR 0035).                                                                             | `node scripts/check-release.mjs` after a release build          |
| A11 | Electron is a supported major (electronjs.org/docs/latest/tutorial/electron-timelines) and current within it.                                                                                            | `package.json`, `docs/COMPATIBILITY.md`                         |

## B. IPC (ADR 0005, 0025; `ipc-channel` skill)

| #   | Check                                                                                                                         | Where                                                      |
| --- | ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| B1  | Every channel in `ipc-channels.ts` has a contract with request **and** response schemas (`strictObject` for requests).        | `src/shared/ipc-channels.ts`, `src/shared/ipc-contract.ts` |
| B2  | Every handler is registered through `createIpcRegistrar` (sender frame checked, roles per channel); none with bare `ipcMain`. | `grep -rn "ipcMain\." src/main`                            |
| B3  | No channel takes a file-system path from a page; files come from dialogs, known folders, or paths main produced itself.       | handlers in `src/main/**`                                  |
| B4  | Size limits on payloads that carry documents or files (a page cannot make main hold gigabytes).                               | `ipc-contract.ts`                                          |
| B5  | Errors the user sees return as `status: 'error'` with a message key — no stack traces or absolute paths shown.                | handlers, renderer notices                                 |

## C. Files the app reads (imports)

For each importer: what happens with a **damaged** file (truncated, wrong encoding), a **wrong** file (another format
renamed), a **huge** file, and a **hostile** one. Build the cases in the scratchpad from the fixture.

| #   | Input                     | Check                                                                                                                                                                           | Where                                                                               |
| --- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| C1  | Project / seed JSON       | Size limit before parsing; JSON parse errors caught; schema + migrations reject unknown shapes; message in the interface language.                                              | `src/main/project-handlers.ts`, `src/core/migrations`, `src/core/model/validate.ts` |
| C2  | JSON Resume               | Same as C1; URLs kept as text and rendered only if https/mailto.                                                                                                                | `src/core/export/json-resume.ts` (import side)                                      |
| C3  | Project zip               | Entry count, total uncompressed size and ratio limits (zip bomb); entry names cannot leave the target (`..`, absolute, drive letters, backslashes); only expected entries read. | `src/main/storage/project-zip.ts`                                                   |
| C4  | Theme zip / folder        | As C3, plus: manifest schema; CSS cannot reach outside (`url()` to remote or `file:`, `@import`); CSS cannot hide text (contrast checks); no scripts or HTML in a theme.        | `src/main/themes/*`, `src/core/themes/*`                                            |
| C5  | Fonts                     | Signature check (TTF/OTF/WOFF), size limit, family name sanitized before it becomes a file or CSS name.                                                                         | `src/main/fonts/font-library.ts`                                                    |
| C6  | Rating icons              | SVG: no scripts, event handlers, `foreignObject`, external references; raster: signature and size.                                                                              | `src/main/icons/icon-library.ts`, `src/core/rating`                                 |
| C7  | Files inspected           | _Inspect a file_ reads only, in the renderer, with a size limit; parser errors shown, not thrown.                                                                               | `src/renderer/src/export/InspectFile.tsx`                                           |
| C8  | Preferences, window state | A corrupt `preferences.json` or `*-window.json` falls back to defaults field by field.                                                                                          | `src/main/preferences.ts`, window controllers                                       |

## D. Files the app writes (exports and storage)

| #   | Output               | Check                                                                                                                                                                                                  | How                                                                      |
| --- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| D1  | PDF                  | No `/JavaScript`, `/JS`, `/OpenAction`, `/AA`, `/Launch`, `/EmbeddedFile`, `/RichMedia`, `/SubmitForm`, `/ImportData`; `/URI` only https or mailto.                                                    | Search the exported fixture PDF (decompressed objects) in the scratchpad |
| D2  | DOCX                 | Content type is `.docx` (not macro-enabled); no `vbaProject.bin`, `oleObject`, `altChunk`, `activeX`; external relationships only hyperlinks with https/mailto; no field codes (`INCLUDETEXT`, `DDE`). | Unzip the exported fixture DOCX in the scratchpad                        |
| D3  | HTML                 | No scripts; CSP meta; links only https/mailto; fonts embedded, no remote URLs.                                                                                                                         | Exported fixture HTML                                                    |
| D4  | Markdown, text, JSON | Link targets limited to https/mailto; nothing executable.                                                                                                                                              | Exported fixture files                                                   |
| D5  | Text from the CV     | User text never becomes markup: escaped in HTML/PDF, XML-escaped in DOCX, structured in JSON.                                                                                                          | `src/core/render/escape.ts`, DOCX builder                                |
| D6  | Storage              | Writes are atomic and inside folders main owns; backups before replacing; a failed write leaves the old file.                                                                                          | `src/main/storage/atomic-write.ts`, `path-guard.ts`                      |
| D7  | File names           | Export names reduced to a bare file name (no separators, reserved Windows names, control characters).                                                                                                  | `src/core/export/filename.ts`                                            |

## E. Dependencies and supply chain

| #   | Check                                                                                                                           | How                                                                 |
| --- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| E1  | `npm audit`: every advisory triaged — ships (`shipped-packages.mjs`, not `--omit=dev`) or not, reachable or not, fixed version. | `docs/security/advisories.md`                                       |
| E2  | Every package resolves from `registry.npmjs.org` with an integrity hash; no git, URL or file dependencies.                      | `package-lock.json`                                                 |
| E3  | Packages with install scripts are known and needed (2026-12-23: `electron-winstaller`, `fsevents`, both dev-only).              | `hasInstallScript` in `package-lock.json` (`npm query` misses them) |
| E4  | Licences of shipped packages, fonts and voices are recorded.                                                                    | `npm run notices` (fails when stale)                                |
| E5  | Pinned versions and why.                                                                                                        | `docs/COMPATIBILITY.md`                                             |

## F. Build, release and repository

| #   | Check                                                                                                                               | Where                                                   |
| --- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| F1  | The installer and portable ship only `out/`, resources and legal files; no source maps, no `.env*`, no test data.                   | `electron-builder.yml` `files`, unpacked app            |
| F2  | Releases carry `SHA256SUMS.txt`; signing status stated in the notes (SmartScreen, backlog #25).                                     | `docs/releases/`, `docs/PACKAGING.md`                   |
| F3  | No remote CI or workflow files (`.github/workflows`) — by decision; nothing in the repository runs on a server.                     | repository tree                                         |
| F4  | Repository guards intact: privacy check (pre-commit and Claude hook), deny rules, `.gitignore` for the seed, `reference/`, `.env*`. | `.claude/settings.json`, `.claude/hooks/`, `.gitignore` |
| F5  | `check:privacy -- --history` clean, or each known match recorded with the owner's decision.                                         | command output                                          |
| F6  | `SECURITY.md` tells people how to report a problem privately.                                                                       | `SECURITY.md`                                           |
