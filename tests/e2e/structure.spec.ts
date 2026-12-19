import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import JSZip from 'jszip';
import type * as PdfJs from 'pdfjs-dist';
import { expect, test, type Page } from '@playwright/test';
import { launchWithFixtureProject, ROOT, waitForSaved, type LaunchedApp } from './helpers/launch';

let ctx: LaunchedApp;
let exportDir: string;
const SECTION = 'open-source-projects';

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  exportDir = mkdtempSync(join(tmpdir(), 'cv-builder-structure-'));
  ctx = await launchWithFixtureProject({ exportDir });
});

test.afterAll(async () => {
  await ctx.dispose();
  rmSync(exportDir, { recursive: true, force: true });
});

async function pdfText(path: string): Promise<string> {
  const pdfjs = (await import(
    pathToFileURL(join(ROOT, 'node_modules/pdfjs-dist/legacy/build/pdf.mjs')).href
  )) as typeof PdfJs;
  const task = pdfjs.getDocument({ data: new Uint8Array(readFileSync(path)) });
  const doc = await task.promise;
  let text = '';
  for (let n = 1; n <= doc.numPages; n++) {
    for (const item of (await (await doc.getPage(n)).getTextContent()).items) {
      if ('str' in item) text += item.str + (item.hasEOL ? '\n' : ' ');
    }
  }
  await task.destroy();
  return text.replace(/\s+/g, ' ');
}

async function docxText(path: string): Promise<string> {
  const zip = await JSZip.loadAsync(readFileSync(path));
  const xml = (await zip.file('word/document.xml')?.async('string')) ?? '';
  return [...xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join(' ');
}

async function exportFile(window: Page, variantId: string, format: 'pdf' | 'docx', locale: string) {
  await window.getByTestId('nav-export').click();
  await window.getByTestId('export-variant').selectOption(variantId);
  await window.getByTestId('export-locale').selectOption(locale);
  await window.getByTestId(`export-format-${format}`).check();
  const name = (await window.getByTestId('export-filename').textContent()) ?? '';
  await window.getByTestId('export-run').click();
  await expect(window.getByTestId('export-result')).toHaveAttribute('data-verified', 'true', {
    timeout: 30_000,
  });
  return join(exportDir, name);
}

test('creates a custom section with its own fields, translates it and shows it in one variant only', async () => {
  const { window } = ctx;
  await window.getByTestId('nav-editor').click();
  await window.getByTestId('tree-add-section').click();
  await window.getByTestId('new-section-title').fill('Open Source Projects');
  await window.getByTestId('new-section-type').selectOption('entries');
  await window.getByTestId('new-section-create').click();
  await expect(window.getByTestId(`section-form-${SECTION}`)).toBeVisible();

  // Its own field: a repository link.
  await window.getByTestId('section-structure').locator('summary').click();
  await window.getByTestId('field-add-name').fill('Repository');
  await window.getByTestId('field-add-type').selectOption('url');
  await window.getByTestId('field-add').click();
  await expect(window.getByTestId('field-row-repository')).toBeVisible();

  // One entry, in English and Spanish.
  await window.getByTestId('add-item').click();
  const form = window.getByTestId(`section-form-${SECTION}`);
  // The item's title (the section's own title input also ends in "__title__-").
  const itemTitle = form.locator(`input[id$="__title__-"]:not([id="f__${SECTION}__-__title__-"])`).first();
  await itemTitle.fill('Test data generator');
  await form.locator('input[id$="__repository__-"]').first().fill('https://example.org/ana/generator');
  await window.getByTestId('locale-es').click();
  await window.locator(`[id="f__${SECTION}__-__title__-"]`).fill('Proyectos open source');
  await itemTitle.fill('Generador de datos de prueba');
  await window.getByTestId('locale-en').click();
  await waitForSaved(window);

  const saved = ctx.readProject();
  const section = saved.sections.find((s) => s.id === SECTION);
  expect(section?.items).toHaveLength(1);
  expect(section?.items[0]?.values).toMatchObject({
    title: { en: 'Test data generator', es: 'Generador de datos de prueba' },
    repository: 'https://example.org/ana/generator',
  });

  // A variant that shows it; "General" hides it.
  await window.getByTestId('nav-variants').click();
  await window.getByTestId('variant-duplicate').click();
  const second = (
    (await window.locator('[data-testid^="variant-select-"]').nth(1).getAttribute('data-testid')) ?? ''
  ).replace('variant-select-', '');
  await window.getByTestId('variant-select-general').check();
  await window.getByTestId('variant-tab-content').click();
  await window.getByTestId(`vsection-${SECTION}`).uncheck();
  await waitForSaved(window);

  const withIt = await exportFile(window, second, 'pdf', 'es');
  const withoutIt = await exportFile(window, 'general', 'pdf', 'es');
  // Theme C prints headings in capitals.
  expect(await pdfText(withIt)).toContain('PROYECTOS OPEN SOURCE');
  expect(await pdfText(withIt)).toContain('Generador de datos de prueba');
  expect(await pdfText(withoutIt)).not.toContain('PROYECTOS OPEN SOURCE');
  const docxWith = await docxText(await exportFile(window, second, 'docx', 'es'));
  const docxWithout = await docxText(await exportFile(window, 'general', 'docx', 'es'));
  expect(docxWith).toContain('Proyectos open source');
  expect(docxWith).toContain('Generador de datos de prueba');
  expect(docxWith).toContain('example.org/ana/generator');
  expect(docxWithout).not.toContain('Proyectos open source');
  expect(existsSync(withoutIt)).toBe(true);
});

test('changing a field type shows its impact, keeps the original values hidden, and can be undone', async () => {
  const { window } = ctx;
  await window.getByTestId('nav-editor').click();
  await window.getByTestId('tree-experience').click();
  await window.getByTestId('section-structure').locator('summary').click();
  await window.getByTestId('field-type-location').selectOption('date');
  const impact = window.getByTestId('structure-impact');
  await expect(impact).toBeVisible();
  await expect(impact).toContainText('(original)');
  await window.getByTestId('structure-confirm').click();
  await expect(window.getByTestId('field-row-location-original')).toBeVisible();
  await waitForSaved(window);
  const exp = () => ctx.readProject().sections.find((s) => s.id === 'experience');
  expect(exp()?.items.some((i) => typeof i.values['location-original'] === 'object')).toBe(true);

  await window.getByTestId('history-undo').click();
  await expect(window.getByTestId('field-row-location-original')).toHaveCount(0);
  await waitForSaved(window);
  expect(exp()?.items.every((i) => i.values['location-original'] === undefined)).toBe(true);

  // Redo from the native Edit menu (the same item Ctrl+Y triggers).
  await ctx.app.evaluate(({ Menu }) => {
    Menu.getApplicationMenu()?.getMenuItemById('app-redo')?.click();
  });
  await expect(window.getByTestId('field-row-location-original')).toBeVisible();
  await ctx.app.evaluate(({ Menu }) => {
    Menu.getApplicationMenu()?.getMenuItemById('app-undo')?.click();
  });
  await expect(window.getByTestId('field-row-location-original')).toHaveCount(0);
});

test('typing a word is one undo step', async () => {
  const { window } = ctx;
  await window.getByTestId('tree-profile').click();
  const name = window.locator('[id="f__profile__-__name__-"]');
  const before = await name.inputValue();
  await name.focus();
  await window.keyboard.press('End');
  await name.pressSequentially(' X', { delay: 20 });
  await expect(name).toHaveValue(`${before} X`);
  await window.getByTestId('history-undo').click();
  await expect(name).toHaveValue(before);
  await window.getByTestId('history-redo').click();
  await expect(name).toHaveValue(`${before} X`);
  await window.getByTestId('history-undo').click();
});

test('Ctrl+Z inside a text field undoes one step of the project, never two', async () => {
  const { window } = ctx;
  const name = window.locator('[id="f__profile__-__name__-"]');
  const before = await name.inputValue();
  await name.focus();
  await window.keyboard.press('End');
  await name.pressSequentially(' A', { delay: 20 });
  await window.waitForTimeout(1200); // a pause: the next word is a new undo step
  await name.pressSequentially(' B', { delay: 20 });
  await expect(name).toHaveValue(`${before} A B`);
  await window.keyboard.press('Control+z');
  await expect(name).toHaveValue(`${before} A`);
  await window.keyboard.press('Control+y');
  await expect(name).toHaveValue(`${before} A B`);
  await window.keyboard.press('Control+z');
  await window.keyboard.press('Control+z');
  await expect(name).toHaveValue(before);
});

test('reorders sections with the keyboard (drag and drop)', async () => {
  const { window } = ctx;
  const order = () => ctx.readProject().sections.map((s) => s.id);
  const before = order();
  const handle = window.getByTestId('tree-row-languages').locator('.drag-handle');
  await handle.focus();
  // dnd-kit measures positions between key presses: give it a frame or two each time.
  await window.keyboard.press('Space');
  await window.waitForTimeout(150);
  await window.keyboard.press('ArrowUp');
  await window.waitForTimeout(150);
  await window.keyboard.press('Space');
  await waitForSaved(window);
  const after = order();
  expect(after.indexOf('languages')).toBe(before.indexOf('languages') - 1);
  await window.getByTestId('history-undo').click();
  await waitForSaved(window);
  expect(order()).toEqual(before);
});

test('makes a backup and restores it', async () => {
  const { window } = ctx;
  await window.getByTestId('nav-settings').click();
  await window.getByTestId('backup-now').click();
  await expect(window.locator('[data-testid="backup-row"][data-reason="manual"]')).toHaveCount(1);
  const original = ctx.readProject().profile.name;

  await window.getByTestId('nav-editor').click();
  await window.getByTestId('tree-profile').click();
  await window.locator('[id="f__profile__-__name__-"]').fill('Changed Name');
  await waitForSaved(window);

  await window.getByTestId('nav-settings').click();
  const manual = window.locator('[data-testid="backup-row"][data-reason="manual"]');
  await manual.getByTestId('backup-restore').click();
  await manual.getByTestId('backup-restore-confirm').click();
  await expect(window.locator('[data-testid="backup-row"][data-reason="before-restore"]')).toHaveCount(1);
  await waitForSaved(window);
  expect(ctx.readProject().profile.name).toBe(original);
});

test('exports the whole project as a zip and imports it into another profile', async () => {
  const { window } = ctx;
  // A user theme travels in the zip too.
  const saved = await window.evaluate(() =>
    globalThis.window.cvApi.saveTheme({
      themeId: 'minimal-ats',
      patch: {},
      mode: 'new',
      name: 'Zip Travel Theme',
    }),
  );
  if (saved.status !== 'saved') throw new Error('theme not saved');
  await window.getByTestId('zip-export').click();
  await expect(window.getByTestId('zip-message')).toContainText('.zip');
  const zipName = /CV-Builder-project-[\d-]+\.zip/.exec(
    (await window.getByTestId('zip-message').textContent()) ?? '',
  )?.[0];
  const zipPath = join(exportDir, zipName ?? '');
  expect(existsSync(zipPath)).toBe(true);

  const other = await launchWithFixtureProject({ openFile: zipPath });
  try {
    await other.window.getByTestId('nav-settings').click();
    await other.window.getByTestId('zip-import').click();
    await other.window.getByTestId('zip-import-confirm').click();
    await expect(other.window.getByTestId('zip-message')).toBeVisible();
    await other.window.getByTestId('nav-editor').click();
    await expect(other.window.getByTestId(`tree-${SECTION}`)).toBeVisible();
    expect(other.readProject().variants).toHaveLength(2);
    // The imported theme is available at once, without restarting.
    await other.window.getByTestId('nav-themes').click();
    await expect(other.window.getByTestId(`theme-${saved.themeId}`)).toBeVisible();
  } finally {
    await other.dispose();
  }
});
