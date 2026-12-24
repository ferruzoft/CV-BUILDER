# ADR 0043 — The installers are built with a current NSIS

- **Status:** accepted
- **Date:** 2026-12-24
- **Backlog:** item 34 (version 0.1.3, branch `v0.1.3-nsis`); decision D41; closes SA-20261223-29

## Context

electron-builder 26.18 builds the installers and the portable with its own copy of NSIS 3.0.4.1, from 2019. NSIS has closed
three holes since, which let another account of the same computer take the rights of an installer or an uninstaller: in
3.09 (each uninstaller has its own temporary folder), in 3.11 and in 3.12 (how the temporary folder of an elevated installer
is made). electron-builder offers NSIS 3.12 as a choice (`toolsets.nsis: 1.2.1`), marked beta.

## Spike (2026-12-24)

| What                               | Result                                                                                                                                  |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `toolsets.nsis: 1.2.1` alone       | **Does not build**: `unterminated string parsing line at <command line>`                                                                |
| Why                                | That set runs through a `makensis.cmd`, and cross-spawn 7.1 (a security fix) doubles the quotes of what it hands to a `.cmd`            |
| The same compiler, called directly | Builds                                                                                                                                  |
| Plug-ins electron-builder uses     | The same files in both sets, byte by byte (`UAC`, `StdUtils`, `nsis7z`, `nsProcess`, `WinShell`); NSIS's own are new                    |
| Is there something newer?          | NSIS 3.13, only in the electron-builder 27 alphas. Its changelog has no security fix after 3.12, only a crash in a function nobody uses |

The failure is known (electron-builder issue 10689). It is fixed in its code, but in no version published up to 26.18.1.

## Decision

- **NSIS 3.12**, through `toolsets.nsis: 1.2.1`.
- **`scripts/nsis-compiler.mjs`**, an electron-builder hook, points it at the compiler itself
  (`ELECTRON_BUILDER_NSIS_DIR`, a variable electron-builder reads for this purpose). It is what electron-builder's own fix
  does. The download still comes from electron-builder, with its hash checked. **It goes** when we upgrade to a version with the
  fix.
- **`check-release` refuses an installer or a portable built with an NSIS older than 3.12.** The version is read in the
  `.exe` itself, so a change in electron-builder cannot take us back without notice.
- **`check:update` updates from an installer built with the old NSIS**, as everyone with 0.1.2 or earlier will: the
  uninstaller that runs in an update is the old one.
- **The app no longer carries `elevate.exe`** (`packElevateHelper: false`), a program that raises rights for apps that
  update themselves. CV Builder does not, and nothing used it.

## Alternatives

- **Waiting** for an electron-builder that calls the compiler well, the plan if something failed. What failed was building,
  not the installers, and the way around it is small, uses what electron-builder offers and has an end.
- **An older cross-spawn**: it would bring back the hole its fix closed.
- **NSIS 3.13 by hand** (`customNsisBinary`): a pair that electron-builder 26 never tested, with nothing to gain.

## Checked on Windows 10, with the real files

- `npm run check:update`: 12 of 12 (14 of 14 with the two checks that item 38 added).
- The wizard, with its windows: 0.1.2 updated to 0.1.3 in the same folder; _Cancel_ changes nothing; the messages for the
  same version and for a newer one, with their default button; a folder with someone's files; "run now" unticked; the installed
  app opens; the uninstaller leaves no files, shortcuts or registry entry.
- The portable: opens, twice at once, closes and leaves nothing; without enough space and with an app that cannot be opened it
  says so, with codes 112 and 5.

**Not checked:** the installation for all users, which needs a person to accept Windows' question; the ARM64 installer on an
ARM64 computer; Windows 11.

## Found on the way

- **The portable's window stayed 15 seconds when the app ended at once**, although ADR 0037 says it does not: `StdUtils` gives
  the process as `hProc:000005A4`, and the script passed that text to Windows as if it were the number. Measured with a
  program that ends at once: 17 s before, 0.9 s after. It was the same with the old NSIS.
- Every installation leaves a copy of the installer (142 MB) in the user's profile, for updates that the app does not make
  by itself. It is not new and not NSIS. `build/installer.nsh` now deletes it, at the end of an installation and when
  uninstalling (backlog item 38).
