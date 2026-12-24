---
name: deps-upgrade
description: Research, add or upgrade CV Builder dependencies (Electron, Vite, React, TypeScript, Playwright, docx, pdf-lib, fonts…) with verified versions and compatibility, and record the decision. Use when the user asks to update dependencies, add a library, check vulnerabilities, or run check:compat.
disable-model-invocation: true
argument-hint: "[package or 'all']"
---

# Dependency research and upgrades

Never pick versions from memory: they move faster than training data, and peer ranges decide what works.

1. **Research** (the main agent can do this directly; use the web-fetch agent for release notes):
   - `npm view <pkg> version`, `npm view <pkg>@<v> peerDependencies engines --json`, `peerDependenciesMeta`.
   - Electron: `https://releases.electronjs.org/releases.json` → bundled Node/Chromium and whether the major
     is among the three supported stable majors.
   - Licenses for anything shipped (fonts included).
2. **Install exactly**: `npm install -D -E <pkg>@<version>` — every library is a devDependency, Vite bundles
   main and renderer and the package ships no `node_modules` (ADR 0015); `dependencies` stays empty. Never
   `--force` or `--legacy-peer-deps`; a peer conflict is a finding, not an obstacle.
3. **Check**: `npm run check:compat` (its "shipped in the app" audit covers what `src/` imports and their
   dependencies; `npm audit --omit=dev` sees nothing here). Native modules: avoid — a library that cannot be
   bundled breaks the no-`node_modules` package and needs an ADR.
4. **Verify**: the `verify` skill, full level (packaged E2E) — ESM/CJS and asar problems only show there.
5. **Record**: `npm run notices` (the shipped licences file; `check:compat` already refuses a licence outside
   the allow-list), `docs/COMPATIBILITY.md` (version, date, why) and an ADR when you reject a newer version or
   replace a library.

Constraints already decided (re-check them, do not silently undo them):

- TypeScript stays on 6.0.x while typescript-eslint's peer range excludes 7 (ADR 0001).
- `@types/node` matches the Node bundled in Electron (24.x for Electron 45).
- `@cantoo/pdf-lib` instead of the unmaintained `pdf-lib` (ADR 0003).
- `pdfjs-dist` is a devDependency (renderer bundle + tests; avoids packaging a native canvas).
- NSIS 3.12 comes from electron-builder with a hook, `scripts/nsis-compiler.mjs`, that goes with the first version after
  26.18.1 that launches the Windows compiler directly (ADR 0043). After any electron-builder upgrade: `npm run dist:win`
  and `npm run check:update`.
- `docker/linux/Dockerfile` pins the images that build the Linux packages by digest: when the Node of the tooling changes,
  and at each version, renew both (`docker buildx imagetools inspect <name>`), then `npm run check:linux`.
- electron-builder's audit findings are dev-only; each one and its decision is in `docs/security/advisories.md`.

Target: $ARGUMENTS
