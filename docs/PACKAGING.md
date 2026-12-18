# Packaging

There is no remote CI. Every installer is built locally.

| Script               | Targets                                             | Build it from                                                                                                    |
| -------------------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `npm run dist:win`   | NSIS installer (x64, arm64) + portable `.exe` (x64) | **Windows 10/11** (primary)                                                                                      |
| `npm run dist:mac`   | `dmg` + `zip`, universal (Intel + Apple Silicon)    | **macOS only** (dmg tooling and universal merge require macOS)                                                   |
| `npm run dist:linux` | AppImage, `.deb`, `.rpm`                            | **Linux**, **WSL2** on Windows, or Docker (`electronuserland/builder` image). `.rpm` needs `rpmbuild` installed. |

Output goes to `release/<version>/` (git-ignored).

## Quick smoke test without an installer

```bash
npm run build
npx electron-builder --dir            # current OS, unpacked app in release/<version>/<os>-unpacked
```

Run the E2E suite against the packaged app:

```bash
# Windows (Git Bash / PowerShell: set the variable accordingly)
CV_BUILDER_E2E_EXECUTABLE="$PWD/release/0.1.0/win-unpacked/CV Builder.exe" npx playwright test
# macOS
CV_BUILDER_E2E_EXECUTABLE="$PWD/release/0.1.0/mac-universal/CV Builder.app/Contents/MacOS/CV Builder" npx playwright test
# Linux
CV_BUILDER_E2E_EXECUTABLE="$PWD/release/0.1.0/linux-unpacked/cv-builder" npx playwright test
```

## Linux from Windows with Docker

```bash
docker run --rm -ti -v "${PWD}":/project -w /project electronuserland/builder:wine \
  bash -c "npm ci && npm run dist:linux"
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

## Optional: fully hardened build

ADR 0005 keeps the `enableNodeCliInspectArguments` fuse on so Playwright can drive the packaged app. For a release
build that will not be E2E-tested, set it to `false` in `electron-builder.yml`.
