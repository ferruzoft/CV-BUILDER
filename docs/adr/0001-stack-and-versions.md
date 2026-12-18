# ADR 0001 — Stack and versions

- **Status:** accepted
- **Date:** 2026-12-18
- **Phase:** 0

## Context

The brief requires checking the latest stable versions at build time (not from memory), validating
Electron's bundled Node/Chromium and support window, and peer compatibility without `--force`.

## Decision

- **Electron 45.8.2** (Node 24.24.0, Chromium 156): latest stable; 45/44/43 are the supported majors.
- **electron-vite 6 + Vite 8 + React 19** for main/preload/renderer builds with one config file.
- **TypeScript 6.0.3**, strict mode plus `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`.
- **ESLint 10 (flat config) + typescript-eslint 8.76 `strictTypeChecked`**, Prettier 3.
- **Vitest 5** for unit tests, **Playwright 1.66 `_electron`** for E2E.
- Renderer-only libraries (React, Radix, i18next, Zustand, dnd-kit, pdfjs-dist…) are **devDependencies**:
  Vite bundles them into the renderer, so they do not need to ship in `node_modules` inside the package.
  Only main-process runtime libraries (`zod`, `docx`, `@cantoo/pdf-lib`, `jszip`) are `dependencies`.

## Alternatives considered

- **TypeScript 7.1.2** (latest): rejected for now. `typescript-eslint@8.76.0` declares
  `peerDependencies.typescript: ">=4.8.4 <6.1.0"`; installing 7 would require `--legacy-peer-deps`, which the brief
  forbids, and type-aware lint rules would run against an unsupported compiler.
- **Electron 46**: only in beta (46.0.0-beta.6) on the decision date.
- **Plain Vite + manual Electron wiring**: more configuration to maintain; electron-vite handles the three targets,
  dev-server URL injection and CJS output for the sandboxed preload.

## Consequences

- `npm run check:compat` will keep reporting TypeScript 7 as outdated; this is expected (see COMPATIBILITY.md).
- `baseUrl` is not used (deprecated in TS 6); path aliases are relative `paths` entries.
