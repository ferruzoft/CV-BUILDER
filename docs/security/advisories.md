# Third-party advisories

One row per advisory reported by `npm audit` (or announced elsewhere) for a package CV Builder uses, with the decision
taken (`security-fix` skill). "Ships" means the package is inside the installed app (`scripts/lib/shipped-packages.mjs`);
"reachable" means our code calls the vulnerable part.

| Date       | Package (version)   | Advisory                                                                                                                                         | Severity | Ships             | Reachable                      | Decision     | Fixed in                              |
| ---------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | -------- | ----------------- | ------------------------------ | ------------ | ------------------------------------- |
| 2026-12-23 | `tar` 7.5.24        | 22 advisories below 8.0.0 / 8.0.2 (symlink escapes, PAX parsing, memory DoS), e.g. GHSA-mhqm-9wj8-w7r4, GHSA-mpg7-vg3p-wc3m, GHSA-9239-v992-p74f | high     | no                | no                             | wait         |                                       |
| 2026-12-23 | `plist` 3.1.0       | GHSA-rwwr-mcmf-whxp — recursion in the binary plist parser                                                                                       | high     | no                | no                             | not affected | range corrected to 5.0.0 the same day |
| 2026-12-23 | `minimatch` 10.2.6  | GHSA-g3hv-75wg-m249 (ReDoS), GHSA-c859-jr93-m5j4 (`escape()`)                                                                                    | moderate | no                | no                             | wait         |                                       |
| 2026-12-23 | `semver` 7.7.4      | GHSA-rfgr-cjwv-66j6 — ReDoS in range parsing                                                                                                     | moderate | no                | no                             | wait         |                                       |
| 2026-12-23 | NSIS 3.0.4.1 (tool) | CVE-2025-43715 (fixed in 3.11), CVE-2023-37378 (fixed in 3.09) — temporary and uninstaller folders open to other local accounts                  | high     | in the installers | only when run with more rights | fixed        | 0.1.3 (NSIS 3.12, ADR 0043)           |

**2026-12-23 — the electron-builder chain.** `npm audit` listed 10 packages in the morning and lists 8 since the `plist`
advisory was corrected to 5.0.0 only (`@electron/universal`, `app-builder-lib`, `dmg-builder`, `electron-builder`,
`electron-builder-squirrel-windows`, `minimatch`, `semver`, `tar`). All 8 trace back to the three open rows above, pinned
by `app-builder-lib` 26.18.0. None ships:
none is in the shipped set (`scripts/lib/shipped-packages.mjs`). They run only while we build installers, on our own files and on tools
electron-builder downloads over https from its own releases. No archive, plist or version range from a stranger
reaches them. (`@electron/universal`, macOS builds only, brings its own `minimatch` 9.0.9, in the same situation.)

- **Not** `npm audit fix --force`: it "fixes" by downgrading electron-builder to 26.0.20.
- **Not** `overrides`: forcing `tar` 8 under a build tool that pins 7 trades a theoretical risk
  for a real chance of broken installers.
- **Wait**, and recheck at every release (`release-workflow` step 0): when an electron-builder version moves the
  pins (26.18.1 still sits in the reported range), upgrade it with `deps-upgrade` and close these rows. Rechecked
  2026-12-24 for 0.1.3: the same 8 packages, and no release that moves them.

**2026-12-23 — NSIS.** `npm audit` does not see it: electron-builder 26.18 downloads its own copy of NSIS, 3.0.4.1, and that
code runs inside every installer, uninstaller and portable we publish. Both holes let another account of the same computer swap a file in a temporary folder and gain the rights of the installer. The first needs an installer run as SYSTEM, as a company's
deployment tool does; the second, an uninstaller run with administrator rights. CV Builder installs for the current user
without extra rights, unless the person chooses "for all users".

- **Not now**: the newer set (`toolsets.nsis`, NSIS 3.12) is marked beta in electron-builder, and a change of the tool that
  builds the installer needs the installer, the update, the uninstaller and the portable tried again on a clean computer.
- **Next version**: try it first thing with `deps-upgrade` (backlog item 34), or when electron-builder makes it the default.
- **Done 2026-12-24, for 0.1.3** (ADR 0043): the installers, the uninstaller and the portable are built with NSIS 3.12, which also
  closes a third hole (3.12's own, about elevated installers). `check-release` refuses an older one. The installers of 0.1.2
  and earlier stay as they were published.
