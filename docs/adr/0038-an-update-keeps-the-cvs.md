# ADR 0038 — An update says that the CVs stay

- **Status:** accepted
- **Date:** 2026-12-23
- **Backlog:** item 33 (version 0.1.2, branch `v0.1.2-update-notice`); decision D37 (accepted by the user 2026-12-23)

## Context

The owner asked that the installer, and the portable where it applies, check whether an earlier version is on the
computer and say that it will be replaced without affecting the CVs. In the system's language; English when it is
none of the three. Until now the installer replaced the old version without a word. Nothing was lost, but nobody was
told so.

## Spike (2026-12-23)

- The installer electron-builder writes leaves `DisplayVersion` in its uninstall entry and `InstallLocation` in its
  own key, for the current user (`HKCU`) or for everyone (`HKLM`).
- `customInit` (`build/installer.nsh`) runs in `.onInit`: after electron-builder has looked for an installation and
  before any page or change. For an installation for all users, Windows starts the installer a second time with
  administrator rights, and `customInit` runs again.
- The old version's uninstaller is called with `/KEEP_APP_DATA`, and the data folder (`%APPDATA%\CV Builder`) is only
  deleted with an option nothing uses.

## Decision

### The installer asks

When CV Builder is installed, a message comes before the first page, in Spanish, Portuguese or English. It names both
versions and says that CVs, themes, fonts, icons and backups are not touched.

| Installed     | It says                                                                              | Default |
| ------------- | ------------------------------------------------------------------------------------ | ------- |
| Older         | it will be replaced by this version                                                  | OK      |
| The same      | the same version is installed again, which repairs its files                         | OK      |
| Newer         | we recommend cancelling: the newer one goes, and this one may not open a CV it saved | Cancel  |
| Only a record | nothing: the files are gone, so there is nothing to replace                          | —       |

- Installed for all users, it adds that the same must be chosen in the next step: electron-builder leaves that copy in
  place when the new one is installed only for the current user. With both kinds installed, it talks about the newer.
- _Cancel_ leaves everything as it was and ends with code 1.
- A silent install (`/S`) goes on without asking.
- The second run with administrator rights does not ask again.

### The app says it once

`<userData>/versions.json` keeps which versions have opened the data (`src/main/system/version-marker.ts`). The first
start of another version, with a CV that opens, shows a notice: updated from one version to the other, or older
than the one used before, and the data is still there.

- **It covers the portable**, which installs nothing and so has no installer to say it. It adds that the portable and
  the installed app use the same data.
- **Once per version.** A person who takes turns between the portable and the installed app is not told every time.
- **0.1.1 and earlier left no record**: their data counts as "an earlier version", without a number.
- The notice (ADR 0036) stays until closed: the person did not ask for it and may be looking elsewhere.
- The window asks for it through its own IPC channel, which answers once per start.

### Checking it

`npm run check:update` installs an older version, updates it silently, uninstalls it, and compares the data folder
after each step. It uses the real installer script under another name ("CV Builder Test"), with its own data folder
and registry entries, and a stand-in for the app. It never touches the CV Builder on the computer.

The messages were opened and read by hand in the three languages, for the three cases, with both buttons.

### The app has a folder of its own

Updating and uninstalling delete the installation folder whole: that is how electron-builder's uninstaller works. It
protects the person by adding `CV Builder` to the chosen path, but not when the path already contains that name, and never
in a silent install. Someone who chose their own `CV Builder documents` lost what was in it at the next update
(SA-20261223-28). So `build/installer.nsh` looks at the folder first. It is the app's own when it does not exist, is empty, or already holds CV Builder. The
data folder never is, even before it exists, and neither is a whole drive.

- **With windows**, the app goes into a `CV Builder` folder inside the chosen one, and a message says so. It is said
  after the click on **Install**, not on a page of its own: with one in between, that button said "Next".
- **In a silent install** (`/S`, with or without `/D=`), there is nobody to tell: it stops with code 145
  (`ERROR_DIR_NOT_EMPTY`) and changes nothing.

`npm run check:update` tries the silent cases. The wizard was driven once by hand: folder chosen, message, installation,
uninstallation, and the other file still there.

**What it does not cover.** The uninstaller of 0.1.1 or earlier is the one that runs when updating from it: if that copy
shares a folder with other files, they go (the release notes say so). Files put later inside the app's own folder go too.

## Found in review

- After a CV that could not be opened, the notice waited until the person started another one, and then said that
  everything was as they left it. It is now asked for as soon as the start has an outcome, and only said when that
  outcome is their CV.
- "It will be replaced" was not true for a copy installed for all users when the new one is installed for one.
- `check:update` looked for its name anywhere in an uninstall entry; now only in the entry's own name.

## Consequences

- Each release runs `check:update` (`release-workflow` skill).
- `versions.json` is not part of the project: it does not travel in backups or in the project zip.
