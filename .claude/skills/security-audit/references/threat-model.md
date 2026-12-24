# Threat model — CV Builder

Offline desktop app (Electron 45) that keeps one person's CV as structured data and exports it. No account, no server,
no telemetry. Update it when something below changes.

## What we protect

1. **The person's data**: their CV (name, contact, history), backups, exported files, preferences.
2. **Their computer**: nothing the app reads or runs may execute code, read files outside the app's folders, or
   reach the network.
3. **The people who receive the exports**: a PDF, Word, HTML or JSON made by the app must carry no active content.
4. **The project itself** (public repository): its code, its guards and the trust of whoever installs a release.

## Who might attack, and with what

| Adversary                     | Has                                                                                     | Wants                                                                     |
| ----------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Sender of a file              | A file the user imports: project JSON/zip, JSON Resume, theme zip or folder, font, icon | Run code, read files, crash or corrupt the project                        |
| A compromised dependency      | Code inside an npm package (runtime or build time)                                      | Run code on the user's or a developer's computer, exfiltrate              |
| A contributor with bad intent | A pull request or branch                                                                | Slip in network access, a backdoor, weaker guards, a malicious dependency |
| Someone with local access     | The same Windows account (out of scope for most attacks)                                | Read the data folder, attach a debugger                                   |
| A recipient's software        | Opens an exported file                                                                  | — (the risk is that our export carries something active)                  |

Out of scope: an attacker who already controls the user's account or administrator rights; physical access.

## Where things enter and leave (attack surface)

| Entry / exit                            | Code                                                                                                                            | Main defences today                                                                                                                                                             |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pages (renderer) → main                 | `src/preload/*`, `src/shared/ipc-contract.ts`, `src/main/ipc.ts`, handlers in `src/main/**`                                     | Sandbox, context isolation, Zod both ways, sender role per channel (ADR 0005, 0025)                                                                                             |
| Project import (JSON, zip, JSON Resume) | `src/main/project-handlers.ts`, `src/main/storage/project-zip.ts`, `src/core/migrations`, `src/core/model/validate.ts`          | Schema and migrations; 5 MB, 32 levels, 1000 items a section; zip limits and names (ADR 0035)                                                                                   |
| Themes (zip / folder)                   | `src/main/themes/theme-package.ts`, `theme-registry.ts`, `theme-store.ts`, `src/core/themes`                                    | Manifest schema, one stylesheet policy for every way in (ADR 0035), no scripts or network in the print window                                                                   |
| Fonts and icons                         | `src/main/fonts/font-library.ts`, `src/main/icons/icon-library.ts`, `src/core/rating`                                           | Format checks                                                                                                                                                                   |
| App protocol (`app://`)                 | `src/main/app-protocol.ts`, `src/main/path-guard.ts`                                                                            | `resolveInsideReal` (links followed), CSP headers, font routes serve only fonts                                                                                                 |
| Print window (PDF)                      | `src/main/render/pdf-printer.ts`, `RENDER_CSP`                                                                                  | No scripts, in-memory documents                                                                                                                                                 |
| Exports written to disk                 | `src/main/export/*`, `src/core/export/*`, `src/core/render/*`                                                                   | Read-back verification                                                                                                                                                          |
| Links the user clicks                   | `shell.openExternal` helpers in `src/main/security.ts`                                                                          | Only the manual window (IPC role and its own window-open handler), and only the addresses in `src/shared/manual-links.ts`; main itself opens the help page of a startup problem |
| Session / network                       | `src/main/security.ts` (`disconnectFromNetwork`, `onBeforeRequest`, permission handlers)                                        | No host resolves, no proxy, no WebRTC (ADR 0039); every remote request refused                                                                                                  |
| Data folder and backups                 | `src/main/storage/*`, `src/main/preferences.ts`                                                                                 | Atomic writes, paths owned by main; `versions.json` is read leniently and only shown as a checked version                                                                       |
| Build, packaging, release               | `electron-builder*.yml` (fuses, asar), `build/installer.nsh`, `build/portable.nsi`, `package.json` scripts, `package-lock.json` | Fuses checked by `check-release`, asar integrity, checksums; unsigned (SmartScreen)                                                                                             |
| Repository                              | `.claude/` (deny rules, hooks, skills), `scripts/check-privacy.mjs`, `.gitignore`                                               | Privacy check in a pre-commit hook; no remote CI by decision                                                                                                                    |
