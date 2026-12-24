# Third-party advisories

One row per advisory reported by `npm audit` (or announced elsewhere) for a package CV Builder uses, with the decision
taken (`security-fix` skill). "Ships" means the package is inside the installed app (`scripts/lib/shipped-packages.mjs`);
"reachable" means our code calls the vulnerable part.

| Date       | Package (version)  | Advisory                                                                                                                                         | Severity | Ships | Reachable | Decision     | Fixed in                              |
| ---------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ | -------- | ----- | --------- | ------------ | ------------------------------------- |
| 2026-12-23 | `tar` 7.5.24       | 22 advisories below 8.0.0 / 8.0.2 (symlink escapes, PAX parsing, memory DoS), e.g. GHSA-mhqm-9wj8-w7r4, GHSA-mpg7-vg3p-wc3m, GHSA-9239-v992-p74f | high     | no    | no        | wait         |                                       |
| 2026-12-23 | `plist` 3.1.0      | GHSA-rwwr-mcmf-whxp — recursion in the binary plist parser                                                                                       | high     | no    | no        | not affected | range corrected to 5.0.0 the same day |
| 2026-12-23 | `minimatch` 10.2.6 | GHSA-g3hv-75wg-m249 (ReDoS), GHSA-c859-jr93-m5j4 (`escape()`)                                                                                    | moderate | no    | no        | wait         |                                       |
| 2026-12-23 | `semver` 7.7.4     | GHSA-rfgr-cjwv-66j6 — ReDoS in range parsing                                                                                                     | moderate | no    | no        | wait         |                                       |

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
  pins (26.18.1 still sits in the reported range), upgrade it with `deps-upgrade` and close these rows.
