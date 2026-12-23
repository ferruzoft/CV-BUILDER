import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import JSZip from 'jszip';
import { expect, test, type Page } from '@playwright/test';
import { confirmDialog, launchWithFixtureProject, ROOT, type LaunchedApp } from './helpers/launch';

/** The user's own fonts: add a family, use it in a theme, export PDF and Word with it (ADR 0022). */

const ATKINSON = join(ROOT, 'fixtures/fonts/atkinson-hyperlegible');
const STYLES = ['Regular', 'Bold', 'Italic', 'BoldItalic'];
const atkinsonFiles = STYLES.map((s) => join(ATKINSON, `AtkinsonHyperlegible-${s}.ttf`)).join('|');

async function exportAs(window: Page, exportDir: string, format: 'pdf' | 'docx'): Promise<Buffer> {
  await window.getByTestId('nav-export').click();
  await window.getByTestId('export-mode-single').click();
  await window.getByTestId(`export-format-${format}`).check();
  const fileName = (await window.getByTestId('export-filename').textContent()) ?? '';
  await window.getByTestId('export-run').click();
  await confirmDialog(window);
  const result = window.getByTestId('export-result');
  await expect(result).toHaveAttribute('data-status', 'saved', { timeout: 60_000 });
  return readFileSync(join(exportDir, fileName));
}

test.describe.configure({ mode: 'serial' });

let ctx: LaunchedApp;
const exportDir = mkdtempSync(join(tmpdir(), 'cv-builder-fonts-'));

test.beforeAll(async () => {
  ctx = await launchWithFixtureProject({ openFile: atkinsonFiles, exportDir });
});
test.afterAll(async () => {
  await ctx.dispose();
  rmSync(exportDir, { recursive: true, force: true });
});

test('adding a family chooses it for the theme being edited, and the preview uses it', async () => {
  const { window } = ctx;
  await window.getByTestId('nav-themes').click();
  await window.getByTestId('theme-minimal-ats').check();
  await window.getByTestId('fonts-add').click();
  const result = window.getByTestId('fonts-result');
  await expect(result).toHaveAttribute('data-kind', 'ok');
  await expect(result).toContainText('Atkinson Hyperlegible');
  await expect(window.getByTestId('theme-font')).toHaveValue('Atkinson Hyperlegible');
  await expect(
    window.locator('[data-testid="user-font"][data-family="Atkinson Hyperlegible"]'),
  ).toBeVisible();
  await expect(window.getByTestId('preview-status')).toHaveAttribute('data-status', 'ready', {
    timeout: 30_000,
  });
});

test('the PDF and the Word file carry the font', async () => {
  const { window } = ctx;
  await window.getByTestId('theme-save-as').click();
  await window.getByTestId('theme-new-name').fill('Readable');
  await window.getByTestId('theme-save-new').click();
  await expect(window.getByTestId('theme-readable')).toBeChecked();

  const pdf = (await exportAs(window, exportDir, 'pdf')).toString('latin1');
  expect(pdf).toMatch(/\/BaseFont\s*\/[A-Z]{6}\+AtkinsonHyperlegible/);

  const docx = await JSZip.loadAsync(await exportAs(window, exportDir, 'docx'));
  const fontTable = (await docx.file('word/fontTable.xml')?.async('string')) ?? '';
  expect(fontTable).toContain('Atkinson Hyperlegible');
  expect(Object.keys(docx.files).filter((n) => n.startsWith('word/fonts/')).length).toBeGreaterThanOrEqual(4);
});

test('a font a theme uses cannot be deleted; the message names the theme', async () => {
  const { window } = ctx;
  await window.getByTestId('nav-themes').click();
  await window.getByTestId('font-delete').click();
  const result = window.getByTestId('fonts-result');
  await expect(result).toHaveAttribute('data-kind', 'error');
  await expect(result).toContainText('Readable');
  await expect(window.locator('[data-testid="user-font"]')).toHaveCount(1);
});

test('a font no theme uses can be deleted', async () => {
  const other = await launchWithFixtureProject({ openFile: atkinsonFiles });
  try {
    const { window } = other;
    await window.getByTestId('nav-themes').click();
    await window.getByTestId('theme-minimal-ats').check();
    await window.getByTestId('fonts-add').click();
    await expect(window.getByTestId('fonts-result')).toHaveAttribute('data-kind', 'ok');
    // Adding it only chose it in an unsaved draft: no saved theme uses it.
    await window.getByTestId('theme-discard').click();
    await window.getByTestId('font-delete').click();
    await confirmDialog(window);
    // Done: said in the window's notice (ADR 0036).
    await expect(window.getByTestId('action-notice')).toHaveAttribute('data-kind', 'success');
    await expect(window.getByTestId('action-notice-text')).toContainText('Atkinson Hyperlegible');
    await expect(window.locator('[data-testid="user-font"]')).toHaveCount(0);
  } finally {
    await other.dispose();
  }
});

test('a bundled family is refused with the reason, and nothing is added', async () => {
  const other = await launchWithFixtureProject({
    openFile: join(ROOT, 'resources/fonts/lato/Lato-Regular.ttf'),
  });
  try {
    const { window } = other;
    await window.getByTestId('nav-themes').click();
    await window.getByTestId('fonts-add').click();
    await expect(window.getByTestId('fonts-result')).toHaveAttribute('data-kind', 'error');
    await expect(window.locator('[data-testid="user-font"]')).toHaveCount(0);
  } finally {
    await other.dispose();
  }
});
