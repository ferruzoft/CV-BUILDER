# ADR 0002 — Packager: electron-builder

- **Status:** accepted
- **Date:** 2026-12-18
- **Phase:** 0

## Context

Windows is the primary platform (NSIS or MSI installer **and** a portable build), with full macOS (dmg/zip,
universal or arm64+x64) and Linux (AppImage + deb/rpm) support. There is no CI: every target is built locally
through `npm run dist:*`.

## Decision

Use **electron-builder 26.18.0**, configured in `electron-builder.yml`:

- Windows: `nsis` (x64 + arm64, per-user, directory selectable) and `portable` (x64).
- macOS: `dmg` + `zip`, `universal` arch, hardened runtime, notarization off by default.
- Linux: `AppImage`, `deb`, `rpm`. **Superseded by ADR 0041 (2026-12-24):** no AppImage, and `npm run check:linux`
  instead of the `electronuserland/builder` image.
- Electron Fuses through `electronFuses` (see ADR 0005).

## Alternatives considered

- **Electron Forge 8**: official, but portable Windows builds and NSIS need third-party makers, and the Vite plugin
  duplicates what electron-vite already does. electron-builder produces every required target from one file and is
  the packager documented by electron-vite.

## Consequences

- Which OS can build what: Windows → Windows targets; macOS → mac targets (dmg/universal need macOS);
  Linux targets → Linux, WSL2 or Docker (`electronuserland/builder`). Documented in `docs/PACKAGING.md`.
- electron-builder's own toolchain has non-critical audit findings (dev-only); see COMPATIBILITY.md.
- Verified in Phase 0: `electron-builder --win dir` builds, and the **packaged** app passes the E2E suite.
