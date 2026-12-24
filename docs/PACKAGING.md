# Packaging

There is no remote CI. Every installer is built locally.

| Script               | Targets                                             | Build it from                                                                                                                                                            |
| -------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm run dist:win`   | NSIS installer (x64, arm64) + portable `.exe` (x64) | **Windows 10/11** (primary)                                                                                                                                              |
| `npm run dist:mac`   | `dmg` + `zip`, universal (Intel + Apple Silicon)    | **macOS only** (dmg tooling and universal merge require macOS)                                                                                                           |
| `npm run dist:linux` | `.deb`, `.rpm`                                      | **Linux** or **WSL2** on Windows: `.deb` needs `binutils` and `xz-utils`, `.rpm` needs `rpmbuild`. From **any system with Docker**: `npm run check:linux -- --packages`. |

Output goes to `release/<version>/` (git-ignored).

**Release builds and test builds differ (ADR 0035).** `dist:*` builds with `electron-vite build --mode release` and the
fuses in `electron-builder.yml`: the Node inspector is off and the `CV_BUILDER_E2E_*` variables are ignored. Its last
step, `node scripts/check-release.mjs`, reads every unpacked app under `release/<version>/` and fails if a binary's
fuses differ from the file (or the inspector, Node options or run-as-node are on), if the bundle was built with the
test hooks, or if an installer or the portable was built with an NSIS older than 3.12 (ADR 0043). Playwright cannot attach to such a build. The packaged E2E therefore runs on a **test build** that is never
published: `npm run build` plus
`npx electron-builder --dir -c.electronFuses.enableNodeCliInspectArguments=true`, which the `verify` skill's
`package-e2e.sh` does and then deletes.

What goes into the app (ADR 0015):

- The main process bundles its libraries (docx, pdf-lib, jszip, zod) with Vite, so the package ships **no
  `node_modules`**: `app.asar` is about 7 MB instead of 45 MB. Every runtime library is therefore a
  `devDependency`; `dependencies` stays empty on purpose.
- Built-in themes and the bundled fonts (with their licenses) are `extraResources` next to `app.asar`, and so
  are `legal/LICENSE.txt` and `legal/THIRD_PARTY_NOTICES.md` (ADR 0017), which Settings → About shows.
- The icon is `build/icon.png` (1024 px, rendered from `build/icon.svg`); electron-builder derives the
  Windows `.ico`, the macOS `.icns` and the Linux sizes from it. To change it, edit the SVG and render it at
  1024 × 1024 with a transparent background (any SVG renderer; the PNG must keep its alpha channel).

**The portable** (ADR 0037) unpacks itself to a temporary folder at every start, which takes a few seconds, and deletes
that folder when the app closes. `dist:win` builds it last (`scripts/build-portable.mjs`): electron-builder's nsis
target with our own script, `build/portable.nsi`, configured in `electron-builder.portable.yml`. The script shows a
small window with a moving bar, in the language of Windows, until the app has a window of its own. zlib instead of
lzma makes the file about 180 MB instead of 130, and it opens in less than half the time.

**NSIS** (ADR 0043): `toolsets.nsis` in `electron-builder.yml` chooses 3.12 instead of electron-builder's old default, and the
hook `scripts/nsis-compiler.mjs` lets it run on Windows. When electron-builder is upgraded past 26.18.1, look whether its
notes say that the Windows compiler is launched directly (issue 10689): then remove the hook and its line.

**Updating** (ADR 0038): the installer says which version it replaces and that the CVs stay; the app says it once, on the
first start of another version (`<userData>/versions.json`). `npm run check:update` proves that updating and
uninstalling leave the data alone, with test installers under another name. The app always gets a folder of its own, because
uninstalling deletes that folder whole: a silent install into one with other files ends with code 145. electron-builder's
installer also copies itself to `%LOCALAPPDATA%\cv-builder-updater`, for apps that update themselves; ours deletes that copy.

## How the Windows build is verified

1. The whole E2E battery on a packaged **test build** (temporary data folders, the real data is never used):
   `bash .claude/skills/verify/scripts/package-e2e.sh`.
2. `npm run dist:win` → `CV-Builder-<v>-setup-x64.exe`, `-setup-arm64.exe`, `-portable-x64.exe`; it ends with
   `check-release` (fuses, test hooks off, a current NSIS).
3. Silent install into a throw-away folder (per user, no admin rights):
   `CV-Builder-<v>-setup-x64.exe /S /D=C:\path\to\temp\install` (the `/D=` path last, without quotes).
4. Smoke test of the installed app and of the portable `.exe` with `CV_BUILDER_USER_DATA` pointing to a temp folder
   (still honoured by release builds: it only moves the whole profile): the window appears, the welcome screen
   imports the fixture through the open dialog, a PDF exports.
5. Updating: `npm run check:update`. By hand, with that version still installed, run the installer again: the message
   names both versions, in the language of Windows; _Cancel_ changes nothing.
6. Silent uninstall: `"C:\path\to\temp\install\Uninstall CV Builder.exe" /S` — removes the desktop and
   Start-menu shortcuts and the uninstall registry entry (checked). The data folder is kept, as for any
   uninstall.

## How the Linux build is verified (ADR 0041)

`npm run check:linux`, from any system with Docker running (on Windows, Docker Desktop). It takes about ten minutes the
first time and says how each part went; one that fails does not stop the others.

1. Copies the **versioned files** to a temporary folder and sends only that to Docker. Never mount or send the project's
   folder: it also holds private data that git ignores, and Windows' `node_modules`. New files count once `git add`ed.
2. In Ubuntu 24.04, without a network: the unit tests, and the E2E suite against a packaged test build, in three parts.
3. Installs the `.deb` on a clean Ubuntu 24.04 and the `.rpm` on a clean Fedora 43, neither with Node.js: no library may be
   missing (`ldd`), the window must appear and Chromium's sandbox must be on.
4. With `-- --packages`, and only if everything passed, writes both packages to `release/<version>/`, replacing those of the
   same version: do not run it so on a version already published.

The stages are in `docker/linux/Dockerfile`. The images are removed at the end; Docker's build cache stays (about 6 GB), so
the next run is quicker. Have 15 GB free. To look inside a stage: `docker build --target e2e …` as the script does.

What it cannot show, because a container uses the computer's own kernel and has no desktop: Ubuntu's AppArmor rules for the
sandbox, the system's open and save dialogs, the dock, Wayland, ARM64.

## Quick smoke test without an installer

```bash
npm run build
# current OS, unpacked test build (inspector on) in release/<version>/<os>-unpacked — never publish it
npx electron-builder --dir -c.electronFuses.enableNodeCliInspectArguments=true
```

Or let the `verify` skill's script build, test and clean up (it passes extra Playwright arguments through, e.g.
`bash .claude/skills/verify/scripts/package-e2e.sh tests/e2e/visual.spec.ts --repeat-each=3`).

Run the E2E suite against that test build (a release build refuses Playwright):

```bash
# Windows (Git Bash / PowerShell: set the variable accordingly)
CV_BUILDER_E2E_EXECUTABLE="$PWD/release/<version>/win-unpacked/CV Builder.exe" npx playwright test
# macOS
CV_BUILDER_E2E_EXECUTABLE="$PWD/release/<version>/mac-universal/CV Builder.app/Contents/MacOS/CV Builder" npx playwright test
# Linux
CV_BUILDER_E2E_EXECUTABLE="$PWD/release/<version>/linux-unpacked/cv-builder" npx playwright test
```

## Optional: code signing (Windows)

Unsigned installers trigger SmartScreen warnings. To sign, provide a code-signing certificate:

```bash
set CSC_LINK=C:\path\to\certificate.pfx
set CSC_KEY_PASSWORD=********
npm run dist:win
```

## Optional: signing and notarization (macOS)

Requires an Apple Developer account. Set `CSC_LINK`/`CSC_KEY_PASSWORD` (Developer ID Application certificate),
then `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`, and set `mac.notarize: true` in
`electron-builder.yml`. Without signing, users must right-click → Open the first time.

## Optional: auto-update

Not enabled (the app makes no network requests). If wanted later: add `electron-updater`, a `publish` provider in
`electron-builder.yml`, an opt-in setting (off by default) and an exception for the update host in the session's
request filter. Must remain optional and disableable.

## What the installers refuse (ADR 0028)

- **Windows**: `build/installer.nsh` stops the NSIS installer on Windows older than 10 with a message in the system's
  language. Checked: the include is compiled into the installer (`builder-debug.yml`) and a silent install and
  uninstall still work on Windows 10. The portable `.exe` has no installer and no such check.
- **macOS**: `mac.minimumSystemVersion: '13.0'` (Electron 45 supports Ventura and later). Not tried on a Mac.
- **Linux**: nothing to refuse, the app runs on any distribution still supported. The `.deb` and `.rpm` declare the
  libraries it loads (`electron-builder.yml`: electron-builder's default lists plus two it leaves out), so `apt` and `dnf`
  install what is missing or name it. There is no AppImage (ADR 0041).

## Before building a release: the manual's videos

The manual's videos are MP4 files in `docs/manual/videos/`, bundled with the app and played inside the manual window
(ADR 0030): nothing to upload or configure. If a recorded flow changed in this version, re-record it before building
(`npm run build`, then `npm run manual:videos -- --only <id>`; needs ffmpeg). Attach the three installers, the
`.deb`, the `.rpm` and `SHA256SUMS.txt` to the release.
