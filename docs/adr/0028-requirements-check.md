# ADR 0028 — What a computer needs, checked before it fails

- **Status:** accepted
- **Date:** 2026-12-21
- **Backlog:** item 19 (work package 15); decisions D22 and D23

## Context

The owner asked that the installer, handed to someone else, first check that their computer has what it needs —
Node.js and environment variables were the examples — and otherwise say what to install, with official links, in
the system's language (Spanish, Portuguese, else English).

The packaged app carries Electron, which **includes its own Node.js and Chromium**: the person who installs CV
Builder installs nothing else and sets no environment variables. What can still go wrong is the operating system
itself, the data folder, the disk, a damaged installation — and, for developers building from source, Node and npm.

## Spike (2026-12-21)

Electron 45's own platform list (README of the `45-x-y` branch): "macOS (Ventura and up)", "Windows (Windows 10 and
up)", 64-bit only (x64, arm64; the release notes say 32-bit builds were removed), and on Linux "major Linux
distributions … in versions that are still supported by both Chromium and the distro maker". electron-builder's
NSIS template only refuses versions before Windows 7. The help links in the messages were opened and checked
(the nvm-windows repository has moved; Apple's "upgrade" page was replaced by the current "Update macOS" one).

## Decision

- **Before installing (the installer and the OS)**: the Windows installer (`build/installer.nsh`, NSIS
  `customInit`) stops on Windows older than 10 with a message in the system's UI language (`GetUserDefaultUILanguage`:
  Spanish, Portuguese, else English) and the link to update Windows; it installs and uninstalls normally on Windows
  10 (checked silently). The macOS app declares `minimumSystemVersion: '13.0'`, so macOS shows its own message.
  Linux packages keep electron-builder's dependency lists; the guides explain FUSE for the AppImage. **Superseded by
  ADR 0041 (2026-12-24):** the lists are ours, since electron-builder's leave out two libraries, and there is no AppImage.
- **When the app starts**, before any window (`src/main/system/startup-check.ts`): the data folder can be written
  (a probe file), the app's own folders (themes, fonts, starter kit) are there, and — only if saving works — at
  least 100 MB are free. Fatal problems offer only _Quit_; the disk warning offers _Continue_; both offer the
  official help page when there is one for that platform. Language: the person's choice in the app if any, else the
  system's (`messageLanguage`), Spanish, Portuguese or English.
- **For developers**: `npm run dev` (`predev`, before starting) and `npm ci`/`npm install` (`preinstall`, which
  npm 7+ runs after installing the dependencies — so on an old Node the message comes at the end) run
  `scripts/check-env.mjs`: Node.js and npm against `engines` (npm ≥ 10 added there), with the Node.js download page,
  a version manager for that OS, and how to check the `PATH` — in the system's language. Written without newer
  syntax, so it still reports on an old Node.
- **Docs**: _System requirements_ in the three READMEs and the manual's first chapter — what the app needs, and that
  nothing else has to be installed.
- **Tests**: unit tests for every check (temporary folders, a given free space), the messages and their buttons per
  platform, the language choice, the developer preflight and the installer settings; an E2E starts the app whose
  data folder is a file and reads the message it would show (`CV_BUILDER_E2E_DIALOG_LOG`).

## Found in review

- A failed delete of the write probe (an antivirus holding the new file for a moment) stopped healthy computers
  with "cannot save": only the write counts now. A help button with no browser to open, or any error of the check
  itself, could leave a hidden process holding the single-instance lock: both are caught, and a failing check lets
  the app start as before.
- Escape on the disk warning quit the app; it continues now. The Windows refusal did not answer by itself in a
  silent install and returned success: `/SD IDOK` and exit code 1150 (`ERROR_OLD_WIN_VERSION`). NSIS reads `/SD`
  only after the message text (placed before it, the text is taken for a jump label and the build fails); a unit
  test checks that order, and the installer was rebuilt and installed silently again.
- npm 7+ runs a root `preinstall` after installing the dependencies, so `npm ci` reports an old Node at the end, not
  first (the docs said "first"); `npm run dev` does check before starting. Linux builds are made for the build
  machine's architecture only, so the READMEs say x64. The developer check misread pnpm's version as npm's.
- Two unit tests could not fail; they now assert the real free-space read and the removed probe, and an E2E covers
  the warning path (the app opens after "Continue").

## Alternatives considered

- **Checking for Node.js and environment variables in the installed app**: it would test for things the app does not
  use, and could only confuse.
- **A separate launcher that checks the OS before Electron starts**: Electron itself does not start on an
  unsupported OS, so the check belongs to the installer (Windows) and the OS (macOS `LSMinimumSystemVersion`).
- **Checking the OS version at runtime**: when the app runs, the OS is new enough.

## Consequences

- The portable Windows `.exe` has no installer, so on an older Windows it simply does not start; the README says
  which Windows it needs.
- The macOS and Linux guards are configuration only and have not been tried on those systems.
