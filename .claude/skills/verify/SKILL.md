---
name: verify
description: Prove a CV Builder change works before calling it done or committing — run the right check level (quick, full with the packaged app, visual with screenshots and exported PDFs) and show the evidence. Use this whenever you finish a change, before any commit, at the end of a phase, or when the user asks "¿funciona?", "verifica", "prueba", "compara con la referencia", "verifica que todo sigue funcionando antes de commitear", even if they did not ask for tests.
when_to_use: After edits to src/, themes/, tests/ or build config; before commits; when output (PDF/HTML/UI) changed.
allowed-tools: Bash("${CLAUDE_SKILL_DIR}/scripts/package-e2e.sh" *) Bash(node "${CLAUDE_SKILL_DIR}/scripts/*" *)
---

# Verify

"It compiles" is not evidence. For every change: exercise the changed path, try one thing that should fail
(an invalid input, a forbidden URL, a broken file), and show the output. Report failures with their output;
say plainly what you did not verify (macOS/Linux packaging, for example).

## Levels

**Quick — after each chunk of work and before every commit**

```bash
npm run verify        # check:privacy, format:check, lint, typecheck, unit + coverage, build, E2E (~2 min)
```

While iterating, run the narrow piece first: `npx vitest run <file>`, `npm run typecheck`,
`npx eslint . --max-warnings=0`, and for E2E **always build first** — Playwright runs the built app in
`out/`, so a stale build tests old code:

```bash
npm run build && npx playwright test tests/e2e/<spec>.ts
```

**Full — end of a phase, or after touching packaging, resources (fonts/themes) or main-process paths**

```bash
"${CLAUDE_SKILL_DIR}/scripts/package-e2e.sh" [playwright args]   # electron-builder --dir, E2E against the packaged exe, cleanup
```

Resources resolve differently when packaged (`process.resourcesPath`), so only this level proves fonts,
themes and the asar layout work.

**Visual — when CV output or UI changed** (themes, renderers, export, editor layout)

`npm run verify` already includes `tests/e2e/visual.spec.ts` (pixel comparison of the three themes with
`tests/visual/win32/`). When a theme or renderer change is intended, rewrite the snapshots with
`CV_BUILDER_UPDATE_SNAPSHOTS=1 npx playwright test tests/e2e/visual.spec.ts`, open the new PNGs with the Read
tool and commit them only if they look right. For a closer look:

Scripts write to a folder you pass; use the session scratchpad. Then open PNGs/PDFs with the Read tool.

```bash
node "${CLAUDE_SKILL_DIR}/scripts/app-shots.cjs" "$(pwd)" <outDir> [--theme <id>]   # editor, export, themes, variants, ATS, parser
node "${CLAUDE_SKILL_DIR}/scripts/export-cv.cjs" "$(pwd)" <outDir> --themes minimal-ats,navy-executive,teal-sidebar \
     [--locale en] [--page Letter] [--formats pdf] [--seed fixtures/cv-fixture.json]
node "${CLAUDE_SKILL_DIR}/scripts/pdf-text.mjs" "$(pwd)" <file.pdf> [...]   # pages + text in reading order
```

Comparing with the approved designs in `reference/` uses the user's real data: read
[references/reference-validation.md](references/reference-validation.md) first.

## Known traps (each one cost time before)

- The hidden print window is a real `BrowserWindow`: never assume `app.windows().length === 1`.
- Adding a method to `window.cvApi` breaks the exact key list in `tests/e2e/app-shell.spec.ts` — update it.
- E2E launch env is set by `tests/e2e/helpers/launch.ts` (`CV_BUILDER_USER_DATA` for a temporary profile,
  `CV_BUILDER_E2E_IMPORT` for the file offered on the welcome screen, `CV_BUILDER_E2E_EXPORT_DIR` to skip the
  save dialog, `CV_BUILDER_E2E_SKIP_INTRO=1` so the first-run setup and tour offer do not cover the app).
  Ad-hoc scripts must set the same variables.
- Text extracted from narrow columns contains line breaks: normalize whitespace before matching phrases.
- Assertions must not depend on the OS UI language: use `data-testid`s, not visible labels.
