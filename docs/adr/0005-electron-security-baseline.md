# ADR 0005 — Electron security baseline

- **Status:** accepted
- **Date:** 2026-12-18
- **Phase:** 0

## Context

Follows the official checklist (https://www.electronjs.org/docs/latest/tutorial/security) as of Electron 45.

## Decision

| Checklist item                                                               | Implementation                                                                                                                                                                                                           | Verified by                         |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------- |
| Only load secure, local content                                              | Renderer served from a privileged custom scheme `app://cv-builder/` (not `file://`); path-traversal guard                                                                                                                | E2E + unit (`path-guard`)           |
| No Node integration                                                          | `nodeIntegration: false` (+ workers, subframes)                                                                                                                                                                          | E2E (`require`/`process` undefined) |
| Context isolation                                                            | `contextIsolation: true`                                                                                                                                                                                                 | E2E                                 |
| Process sandboxing                                                           | `sandbox: true` **and** `app.enableSandbox()`; preload bundled as a single CJS file                                                                                                                                      | E2E                                 |
| Content-Security-Policy                                                      | Header on every `app://` response + `<meta>` injected at build time; no remote origins, no `unsafe-eval`, no inline scripts. Dev only: header relaxed for the Vite server                                                | unit + E2E (inline script blocked)  |
| `webSecurity`, no insecure content, no experimental features, no `<webview>` | Explicit in `webPreferences`; `will-attach-webview` prevented                                                                                                                                                            | E2E                                 |
| Limit navigation                                                             | `will-navigate`, `will-redirect`, `will-frame-navigate` → only the app origin                                                                                                                                            | E2E                                 |
| Limit new windows                                                            | `setWindowOpenHandler` → always `deny`; only the manual window hands its links to the OS (ADR 0035)                                                                                                                      | E2E                                 |
| `shell.openExternal` only with trusted content                               | Only `https:` (no credentials) and `mailto:`                                                                                                                                                                             | unit + E2E                          |
| Permission requests                                                          | `setPermissionRequestHandler` / `setPermissionCheckHandler` deny everything                                                                                                                                              | —                                   |
| No remote content                                                            | Chromium starts without a network: no host resolves, no proxy, no WebRTC (ADR 0039); `webRequest.onBeforeRequest` cancels all http/https/ws/wss except the dev server                                                    | E2E (`fetch`, WebRTC, lookups)      |
| Validate IPC senders and payloads                                            | Every `ipcMain.handle` checks `senderFrame.url` is the app origin and validates request **and** response with Zod                                                                                                        | E2E (invalid payload rejected)      |
| Minimal preload API                                                          | `window.cvApi` exposes one function per capability, never `ipcRenderer`                                                                                                                                                  | E2E (exact key list)                |
| Fuses                                                                        | `runAsNode: false`, `enableNodeOptionsEnvironmentVariable: false`, `enableEmbeddedAsarIntegrityValidation: true`, `onlyLoadAppFromAsar: true`, `enableCookieEncryption: true`, `grantFileProtocolExtraPrivileges: false` | packaged E2E                        |
| Keep Electron current                                                        | `npm run check:compat` fails outside the support window                                                                                                                                                                  | script                              |

## Trade-off: `enableNodeCliInspectArguments` stays **enabled**

> **Superseded by ADR 0035 (2026-12-23):** releases ship with this fuse off; only the packaged E2E test build turns it
> on, and `scripts/check-release.mjs` fails a release that has it on.

Playwright's `_electron.launch` attaches through the Node inspector (`--inspect`). The brief's acceptance criteria
require running the E2E suite against the **installed/packaged** app, so this fuse cannot be turned off.
Impact: a local user who can already run the executable could start it with `--inspect` and run code as themselves —
no privilege boundary is crossed for a single-user, offline app. An optional hardened release could be produced
by flipping this fuse after E2E (documented in `docs/PACKAGING.md`).

## Consequences

- Any new IPC channel must be added to `src/shared/ipc-contract.ts` (schema) and `src/shared/ipc-channels.ts`.
- Renderer code cannot use inline `<script>` or remote fonts/images; everything is bundled.
