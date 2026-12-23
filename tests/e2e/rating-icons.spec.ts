import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import JSZip from 'jszip';
import { expect, test, type Page } from '@playwright/test';
import {
  cancelDialog,
  confirmDialog,
  launchWithFixtureProject,
  ROOT,
  type LaunchedApp,
} from './helpers/launch';

/** The user's own rating icon: add it from an SVG, use it in a theme and a variant, export it (ADR 0024). */

async function exportAs(window: Page, exportDir: string, format: 'html' | 'docx'): Promise<Buffer> {
  await window.getByTestId('nav-export').click();
  await window.getByTestId('export-mode-single').click();
  await window.getByTestId(`export-format-${format}`).check();
  const fileName = (await window.getByTestId('export-filename').textContent()) ?? '';
  await window.getByTestId('export-run').click();
  await confirmDialog(window);
  await expect(window.getByTestId('export-result')).toHaveAttribute('data-status', 'saved', {
    timeout: 60_000,
  });
  return readFileSync(join(exportDir, fileName));
}

test.describe.configure({ mode: 'serial' });

let ctx: LaunchedApp;
const exportDir = mkdtempSync(join(tmpdir(), 'cv-builder-icons-'));

test.beforeAll(async () => {
  ctx = await launchWithFixtureProject({ openFile: join(ROOT, 'fixtures/icons/tooth.svg'), exportDir });
});
test.afterAll(async () => {
  await ctx.dispose();
  rmSync(exportDir, { recursive: true, force: true });
});

test('adding an icon with its unit names chooses it for the theme, and the preview uses it', async () => {
  const { window } = ctx;
  await window.getByTestId('nav-themes').click();
  await window.getByTestId('theme-navy-executive').check();
  await window.getByTestId('theme-rating-style').selectOption('icon');
  await expect(window.getByTestId('rating-icons')).toBeVisible();
  await window.getByTestId('icons-add').click();
  await window.getByTestId('icon-name').fill('Muela');
  await window.getByTestId('icon-unit-es').fill('muelas');
  await window.getByTestId('icon-unit-en').fill('teeth');
  await window.getByTestId('icon-unit-pt').fill('dentes');
  await window.getByTestId('icon-submit').click();
  const result = window.getByTestId('icons-result');
  await expect(result).toHaveAttribute('data-kind', 'ok');
  await expect(result).toContainText('Muela');
  await expect(window.getByTestId('theme-rating-icon')).toHaveValue('muela');
  await expect(window.locator('[data-testid="rating-icon"][data-id="muela"] svg path')).toHaveCount(1);
  await expect(window.getByTestId('preview-status')).toHaveAttribute('data-status', 'ready', {
    timeout: 30_000,
  });
});

test('the HTML and the Word file draw the icon; Word describes it with the unit name', async () => {
  const { window } = ctx;
  await window.getByTestId('theme-save-as').click();
  await window.getByTestId('theme-new-name').fill('Dental');
  await window.getByTestId('theme-save-new').click();
  await expect(window.getByTestId('theme-dental')).toBeChecked();

  const html = (await exportAs(window, exportDir, 'html')).toString('utf8');
  expect(html).toContain('class="cv-icons"');
  expect(html).not.toContain('class="cv-stars"');

  const docx = await JSZip.loadAsync(await exportAs(window, exportDir, 'docx'));
  const xml = (await docx.file('word/document.xml')?.async('string')) ?? '';
  expect(xml).toContain(`descr="4.5 of 5 teeth"`); // the fixture variant is in English
});

test('a variant can choose the icon style and an icon of its own', async () => {
  const { window } = ctx;
  await window.getByTestId('nav-variants').click();
  await window.getByTestId('variant-rating').selectOption('icon');
  const picker = window.getByTestId('variant-rating-icon');
  await expect(picker).toBeVisible();
  await expect(picker.locator('option')).toHaveText([/./, 'Muela']);
  await picker.selectOption('muela');
  await expect(picker).toHaveValue('muela');
});

test('an icon a theme or a variant uses cannot be deleted; the message names who uses it', async () => {
  const { window } = ctx;
  await window.getByTestId('nav-themes').click();
  await window.getByTestId('icon-delete').click();
  const result = window.getByTestId('icons-result');
  await expect(result).toHaveAttribute('data-kind', 'error');
  await expect(result).toContainText('General'); // the variant, checked first
  await window.getByTestId('nav-variants').click();
  await window.getByTestId('variant-rating').selectOption('');
  await window.getByTestId('nav-themes').click();
  await window.getByTestId('icon-delete').click();
  await expect(result).toContainText('Dental');
  await expect(window.locator('[data-testid="rating-icon"]')).toHaveCount(1);
});

test('an icon nothing uses is deleted after asking, and the notice says so', async () => {
  const other = await launchWithFixtureProject({ openFile: join(ROOT, 'fixtures/icons/tooth.svg') });
  try {
    const { window } = other;
    await window.getByTestId('nav-themes').click();
    await window.getByTestId('theme-minimal-ats').check();
    await window.getByTestId('theme-rating-style').selectOption('icon');
    await window.getByTestId('icons-add').click();
    await window.getByTestId('icon-name').fill('Muela');
    await window.getByTestId('icon-submit').click();
    await expect(window.getByTestId('icons-result')).toHaveAttribute('data-kind', 'ok');
    // Adding it only chose it in an unsaved draft: no saved theme uses it. The icon list shows with the icon style.
    await window.getByTestId('theme-discard').click();
    await window.getByTestId('theme-rating-style').selectOption('icon');
    await window.getByTestId('icon-delete').click();
    await cancelDialog(window);
    await expect(window.locator('[data-testid="rating-icon"][data-id="muela"]')).toHaveCount(1);
    await window.getByTestId('icon-delete').click();
    await confirmDialog(window);
    await expect(window.locator('[data-testid="rating-icon"][data-id="muela"]')).toHaveCount(0);
    await expect(window.getByTestId('action-notice-text')).toContainText('Muela');
  } finally {
    await other.dispose();
  }
});
