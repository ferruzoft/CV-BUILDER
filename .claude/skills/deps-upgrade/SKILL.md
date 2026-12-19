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
2. **Install exactly**: `npm install -E <pkg>@<version>` (renderer-only libraries are devDependencies — Vite
   bundles them). Never `--force` or `--legacy-peer-deps`; a peer conflict is a finding, not an obstacle.
3. **Check**: `npm audit --omit=dev` (what ships) and `npm run check:compat`. Native modules: avoid; if an
   optional native dependency appears (e.g. pdfjs-dist → @napi-rs/canvas), keep that package out of
   `dependencies` so it is not packaged.
4. **Verify**: the `verify` skill, full level (packaged E2E) — ESM/CJS and asar problems only show there.
5. **Record**: `docs/COMPATIBILITY.md` (version, date, why) and an ADR when you reject a newer version or
   replace a library.

Constraints already decided (re-check them, do not silently undo them):

- TypeScript stays on 6.0.x while typescript-eslint's peer range excludes 7 (ADR 0001).
- `@types/node` matches the Node bundled in Electron (24.x for Electron 45).
- `@cantoo/pdf-lib` instead of the unmaintained `pdf-lib` (ADR 0003).
- `pdfjs-dist` is a devDependency (renderer bundle + tests; avoids packaging a native canvas).
- electron-builder's moderate/high audit findings are dev-only and accepted with reasons in COMPATIBILITY.md.

Target: $ARGUMENTS
