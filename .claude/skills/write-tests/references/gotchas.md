# Gotchas already hit (versions in docs/COMPATIBILITY.md)

## Libraries

- **pdf.js 6** (`pdfjs-dist`): no `isEvalSupported` option (it never uses eval); `destroy()` is on the
  loading task, not on `PDFDocumentProxy` → `const task = getDocument({ data }); const doc = await task.promise; … await task.destroy();`.
  Pass a copy (`bytes.slice()`): the worker transfers the buffer.
- **Zod 4**: `z.record(keySchema, valueSchema)` needs both args; `z.looseObject` / `z.strictObject`;
  `z.partialRecord` for optional enum keys; `z.prettifyError(error)` for readable messages.
- **@cantoo/pdf-lib**: `getInfoDict()` is private (cast to reach custom Info keys); `setKeywords([joined])`
  — it joins the array with spaces.
- **Electron**: `webContents.getLastWebPreferences()` exists at runtime but is untyped; hidden windows count
  in `BrowserWindow.getAllWindows()` — find the visible one with `.find((w) => w.isVisible())`.

## TypeScript 6 / ESLint (typescript-eslint strictTypeChecked)

- No `baseUrl` (deprecated): `paths` entries are relative (`"./src/core/*"`).
- Typed arrays: functions returning PDF bytes declare `Uint8Array<ArrayBuffer>` and copy Buffers with
  `Uint8Array.from(buffer)`.
- `unbound-method`: Zustand store actions are typed as arrow properties (`init: () => Promise<void>`).
- `no-confusing-void-expression`: event handlers that call a void function need braces.
- `prefer-nullish-coalescing` ignores strings on purpose (`text || fallback` must catch `''`).
- `no-dynamic-delete`: use `omitKey()` from `src/core/util/object.ts`.
- `no-control-regex`: keep the eslint-disable comment with its reason when the regex is intentional.

## Playwright

- Test files are compiled as CommonJS: use `__dirname`, not `import.meta.dirname`; type-only imports
  (`import type * as PdfJs from 'pdfjs-dist'`) instead of `typeof import(...)` annotations.
- A blocked navigation leaves Playwright waiting forever on that page: test navigation in its own app
  instance (see `tests/e2e/navigation.spec.ts`).
- Ids of variants created from the UI come from their (translated) default names: select a new variant by
  position (`[data-testid^="variant-select-"]`), never by an id that depends on the UI language.
- Exporting from E2E: the variant decides theme and page size (`export-theme` / `export-page-size` edit the
  active variant and are saved with the project); reset them if later tests expect the defaults.
