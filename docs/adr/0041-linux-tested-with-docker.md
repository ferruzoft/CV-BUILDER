# ADR 0041 — Linux, tested and packaged with Docker

- **Status:** accepted
- **Date:** 2026-12-24
- **Backlog:** item 37 (version 0.1.3, branch `v0.1.3-linux`); decision D39
- **Supersedes:** the Linux targets of ADR 0002, and the Linux part of ADR 0028

## Context

The owner asked whether an Ubuntu image in Docker could run the app, its tests and the Linux build, which until now had
only been compiled in WSL2. A second request came with it: try a computer without Node.js, and make sure that a person
learns what is missing before installing or opening the app.

## Spike (2026-12-24, Docker Desktop on Windows 10, Ubuntu 24.04 and Fedora 43)

**The app runs.** It compiles and opens in Ubuntu, and the unit and E2E suites pass, on a screen that exists only in
memory (Xvfb). The first run found four things:

- **The sandbox.** Docker's default filter forbids the system calls Chromium's sandbox is made of, and the app then
  refuses to open, as it should. With `seccomp=unconfined` it opens with the sandbox on. Playwright adds `--no-sandbox`
  on Linux by itself, so the suite was not testing what people run: the launch helper now passes
  `chromiumSandbox: true`, and a test fails if the switch is there.
- **What a desktop has and a bare image has not**: a window manager (maximizing), `gio` (the trash) and a font.
- **Wider letters.** With the font Linux falls back to, three panels scrolled sideways by a few pixels at the smallest
  window in Spanish and Portuguese. Windows shows the same with a font as wide.
- **A test that measures time** was too tight for the coverage counters there.

**The packages did not open on a clean system.** electron-builder's lists of dependencies leave out two libraries that
Electron loads, `libasound` and `libgbm`. A desktop usually has them; a minimal one does not, and the app then ends
without a window or a message.

| Package    | On a clean system, without Node.js                                                               | Chromium's sandbox                                                                                                            |
| ---------- | ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| `.deb`     | installs what is missing; opens once the two libraries are declared                              | on: the package adds the AppArmor profile Ubuntu 24.04 asks for                                                               |
| `.rpm`     | the same                                                                                         | on                                                                                                                            |
| `AppImage` | needs FUSE 2, which Ubuntu no longer includes; it cannot install anything, nor say what it lacks | the default format always turns it off; the newer one (beta) turns it off where the system restricts it, as Ubuntu 24.04 does |

**A space in the install folder.** Where the system forbids user namespaces, Chromium falls back to a helper program,
`chrome-sandbox`, and cuts its path at the first space: installed in `/opt/CV Builder`, the app did not open
(`failed to execvp: /opt/CV`). The same app in `/opt/cv-builder` opened, with the sandbox on.

**Windows without Node.js.** A Windows container is not a desktop: the only image that fits here, Server Core 2019, has
no Explorer and lacks five of the system files Electron names (Bluetooth, media and composition). There the installer of
0.1.2 unpacked the app and stopped at the step that copies it with Explorer's functions. The unpacked app, run without
Node.js, made its profile and started the interface, then closed with an internal error whose cause was not found; it
never asked for Node.js. On a real Windows 10, with Node.js out of its reach, the same version opened its window and
loaded only its own files and the system's.

**Building from source without the right Node.js** already behaves: with Ubuntu's own Node.js 18, `npm run dev` says in the
system's language which version is there, which is needed and where to get it. With none, the shell says that `npm` does
not exist, before any file of ours runs.

## Decision

- **`npm run check:linux`** (`scripts/check-linux.mjs`, `docker/linux/`) does all of it from any system with Docker. In
  Ubuntu it runs the unit tests and the E2E suite against a packaged test build. It then installs each package on a clean
  image without Node.js, checks that no library is missing, opens the app and checks that the window is there and the
  sandbox is on. `-- --packages` leaves the two packages in `release/<version>/`, and only when everything passed.
- **Docker gets a copy of the versioned files and nothing else.** The project's folder also holds private data that git
  ignores, so it is never mounted (the command `docs/PACKAGING.md` used to give did that), and `check:privacy`, which watches the
  versioned text files, runs first. The tests run without a network.
- **`seccomp=unconfined` is for this check only**: our own code, a plain user, no network, nothing mounted.
- **The two images that build the packages are pinned by digest** (SA-20261224-37); the clean systems that try them are
  today's.
- **`.deb` and `.rpm`, no AppImage.** A package manager is what "tell me what I lack" looks like on Linux: it installs
  the missing library, or refuses and names it. An AppImage can do neither, and would run without the sandbox (ADR 0005)
  on the most common distribution.
- **The dependency lists are ours** (`electron-builder.yml`): electron-builder's, plus the two it leaves out. A list
  replaces the default one, so compare them when upgrading electron-builder.
- **The packages install in `/opt/cv-builder`**: `npm run dist:linux` passes `productName=cv-builder`, which only names
  that folder. The menu, the window and the data folder (`~/.config/CV Builder`) keep the app's name.
- **`desktopName`**: the window and the menu entry share a name, so the dock shows the app's icon.
- **Published as experimental** until someone uses it on a real desktop; the READMEs say what was tested and what was not.

## What this does not cover

A container uses the computer's own kernel (WSL2's, on Windows), not Ubuntu's. So AppArmor's restriction, and the
profile that answers it, were read in the package but not tried. The profile covers the installed app only: on
Ubuntu 24.04, the app run from source needs what Chromium's own message asks for (`chrome-sandbox` owned by root,
mode 4755), which was not tried either. Neither were a real desktop (the system's open and save dialogs, the dock,
Wayland, a screen reader), ARM64, or the visual comparison with the approved designs, which is Windows only. A clean
Windows without Node.js needs a virtual machine or Windows Sandbox; a container does not replace it.

## Consequences

- Linux has a repeatable check, but not part of `verify`: it needs Docker and several gigabytes. It runs at the end of a
  version (`release-workflow`) and when something specific to Linux changes.
- People on distributions without `.deb` or `.rpm` build the app themselves.
