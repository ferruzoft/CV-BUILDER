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
- Keyboard drag and drop (dnd-kit): press Space, an arrow, Space with ~150 ms between them — it measures
  positions between key presses.
- Field inputs: a section's own title input is `f__<section>__-__title__-`, so `[id$="__title__-"]` also
  matches it; exclude it when you mean an item's title.
- Inside `page.evaluate(() => …)` in a test that destructured `const { window } = ctx`, `window` is the
  Playwright page: use `globalThis.window.cvApi`.
- Undo/redo: the menu items have ids `app-undo` / `app-redo`
  (`Menu.getApplicationMenu()?.getMenuItemById('app-undo')?.click()` from `app.evaluate`); real keys
  (`keyboard.press('Control+z')`) are handled by the renderer.
- ESM-only packages (pixelmatch) in the CommonJS-compiled tests: `await import(pathToFileURL(…).href)`, as
  `tests/e2e/visual.spec.ts` does.
- The preview reports "ready" during its debounce while still showing the previous variant: wait for
  `data-rendered="<theme>|<pageSize>|<locale>|<zoom>"` on the `<testId>-pages` element before reading its canvases.
- Pixel tests need a fixed window size and `launchWithFixtureProject({ scale: 1 })` (forces the device
  scale factor), or the page images change with the monitor.
- Unused fixture params: `test.info()` instead of `async ({}, testInfo)` (`no-empty-pattern`).
- Playwright's Electron launch emulates `prefers-color-scheme: light`, so the app's own appearance setting never
  reaches the page: launch with `realColorScheme: true` (helper option → `colorScheme: null`) to test it.
- Each launch gets a fresh profile, so preferences (language, appearance) start from defaults; to test
  persistence, pass the same `userDataDir`, `close()` and launch again, and delete the folder yourself.
- Fresh profiles would show the first-run setup and the tour offer over the app: the helper sets
  `CV_BUILDER_E2E_SKIP_INTRO=1` unless `intro: true`. Native menu items are clicked with
  `Menu.getApplicationMenu()?.getMenuItemById('app-home' | 'app-tutorial')?.click()` from `app.evaluate`.
- A test that relaunches with the same `userDataDir` must close the app in `finally` before deleting the
  folder; otherwise the EPERM from the still-open app hides the assertion that really failed.
- Export has tabs (`export-mode-single|batch|inspect`; the aside's `export-tab-*` are the preview/parser/ATS
  tabs). The metadata step is folded when it has no warnings: call `openMetadata(window)` from the launch
  helper before touching `meta-*` fields.
- User fonts: `fixtures/fonts/atkinson-hyperlegible/` is a real OFL font for tests (not bundled). Several files
  for one dialog go through `CV_BUILDER_E2E_OPEN_FILE` joined with `|`. `registerUserFonts([])` in `afterEach`
  when a unit test registers fonts (the registry in `@core/themes/fonts` is module state).
- Help tips: `help-<topic>` (button, `aria-expanded`), `help-<topic>-text` (visually hidden live region, empty
  when closed) and `help-<topic>-bubble` (the popover you see; check its box against the window).
- Preview window (ADR 0025): find it with `app.windows().find((w) => w.url().endsWith('#preview'))` inside an
  `expect.poll` (the hidden print window is a window too); its panes are `preview-window-<n>-*`. The docked
  previews' "Open in window" is `<testId>-open-window`.
- Manual window (ADR 0027): `app.windows().find((w) => w.url().endsWith('#manual'))`; `manual-chapter-<id>`,
  `manual-content` (`data-chapter`), `manual-lang-<l>`, `manual-search`, `manual-prev`/`manual-next`. Opening it
  needs no project (`welcome-manual`, `home-manual`, menu id `app-manual`).
- Two preload entries must not share runtime imports (`@shared/ipc-channels` constants): the bundler then
  emits a shared chunk that a sandboxed preload cannot load and the window gets no bridge at all. Use
  `import type` and literals typed against the contract (see `src/preload/preview.ts`).
  Starter kit: `starter-kit` / `starter-kit-result`; the zip lands in `CV_BUILDER_E2E_EXPORT_DIR`.
- Playwright's `keyboard.press` reaches the page directly and never triggers native menu accelerators (Ctrl+Z,
  F1…): a test of "this shortcut does not reach the menu" passes whether or not the bug exists. Click menu items
  with `getMenuItemById(...).click()` from `app.evaluate`, and check accelerator routing by reading the code.
