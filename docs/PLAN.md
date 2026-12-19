# Plan by phases

Approved on 2026-12-18. Each phase ends with: summary, how to test, decisions (ADRs) and pending risks.

| Phase | Scope                                                                                                                                                                               | Status  |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| 0     | Version research + `COMPATIBILITY.md`, git + `.gitignore`, scaffolding, security baseline, `npm run verify`, `check:compat`, fictitious fixture                                     | ✅ done |
| 1     | Generic section/field schema (data → Zod at runtime), seed import, JSON persistence (atomic writes, `schemaVersion`, migrations), basic multilingual editor with translation status | ✅ done |
| 2     | Resolver (data + variant + locale → resolved model), theme C, paginated live preview, PDF export with metadata (verify pdf-lib/tagging/XMP risks first)                             | ✅ done |
| 3     | Themes A and B + theme editor (colors, fonts, size, margins, A4/Letter, rating style)                                                                                               | ✅ done |
| 4     | DOCX with visual parity and metadata (stars as images with alt text, embedded font)                                                                                                 | ✅ done |
| 5     | Variants, batch export queue, pre-export metadata panel + post-export verification, ATS panel, parser view, job-offer matching                                                      | ✅ done |
| 6     | Custom sections/fields from the UI (type change without data loss, preview + undo), undo/redo, backups, project zip                                                                 | ✅ done |
| 7     | Packaging (`dist:*`), full E2E on the packaged app, visual regression, docs (README, user guide, new theme, extending the schema)                                                   | ✅ done |

## Notes per phase

- **Phase 7**: the main process bundles its libraries, so the package ships no `node_modules` (ADR 0015).
  Windows installers were verified installed (silent install → full E2E → silent uninstall); macOS was not
  built (no Mac), Linux was checked in WSL2 up to the AppImage. Besides the plan: an Electron
  security-warnings test and a git pre-commit hook for the privacy check.

- **Phase 1**: JSON Resume import/export moves to Phase 2 (together with the JSON renderer, which shares the
  mapping). Section/field _definition_ editing (rename, add fields, change type) is Phase 6 as planned; in
  Phase 1 the editor edits content, section titles, visibility, order and content languages.

- **Phase 2**: besides PDF, the HTML (self-contained), Markdown, ATS text, JSON and JSON Resume exports
  (and JSON Resume import) were delivered, since they share the resolved model. The full pre-export metadata
  panel with editing and custom properties stays in Phase 5; Phase 2 shows the automatic proposal read-only and
  verifies the written file.

- **Phase 6**: besides the plan, drag and drop (sections, fields, items) arrived here, and the Edit menu's
  Undo/Redo now act on the project history (ADR 0014). Lossy field conversions keep the original values in a
  hidden "(original)" field instead of refusing the change.

- **Phase 5**: variants are stored in the project (schema v3, ADR 0013); theme, page size and file name
  template moved from local settings into the variant. Metadata "templates" are the variant's own values with
  placeholders. "Inspect file", the parser view and the ATS checks run in the sandboxed renderer.

- **Phase 4**: the DOCX settings of a theme live in a `docx` block of `manifest.json` instead of a separate
  `docx.json` (ADR 0012). Metadata gained a localized `category`. DOCX page count is not shown (no layout
  engine); the pre-export panel lists the DOCX-only properties read-only, editing stays in Phase 5.

- **Phase 3**: three more OFL fonts (Carlito, Lato, PT Serif) for the theme editor; contrast checks (also an
  ATS guard against hidden text). Themes validated locally against the references (not committed).

## Folder structure

```
src/
  core/        Pure TS (no Electron/React/Node built-ins): schema, migrations, seed import, resolver,
               formatting (dates, ordering, ratings), renderers (html, docx, md, txt, json),
               metadata, ATS rules, filename templates
  shared/      Types and policies shared by main/preload/renderer (IPC contract, CSP, URL policy)
  main/        Windows, security, app:// protocol, IPC handlers, persistence, printToPDF, backups
  preload/     contextBridge → window.cvApi (minimal typed API)
  renderer/    React UI: Editor, Variants, Themes, Export, Settings; i18n es/pt/en
themes/        One folder per theme: manifest.json (with a `docx` block), theme.css (copy a folder to add a theme)
resources/     Bundled fonts (+ licenses)
fixtures/      cv-fixture.json — fictitious data, same structure as the private seed
tests/         unit/ (Vitest), e2e/ (Playwright _electron), visual/ (PDF → PNG snapshots, Windows)
docs/          COMPATIBILITY.md, PACKAGING.md, PLAN.md, adr/
scripts/       check-compat.mjs
```
