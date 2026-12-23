import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import type * as PdfJs from 'pdfjs-dist';
import { readPdfMetadata } from '../../src/core/export/pdf-metadata';
import { confirmDialog, launchWithFixtureProject, ROOT, type LaunchedApp } from './helpers/launch';

async function pdfText(bytes: Uint8Array): Promise<string> {
  const pdfjs = (await import(
    pathToFileURL(join(ROOT, 'node_modules/pdfjs-dist/legacy/build/pdf.mjs')).href
  )) as typeof PdfJs;
  const task = pdfjs.getDocument({ data: bytes.slice() });
  const doc = await task.promise;
  let text = '';
  for (let n = 1; n <= doc.numPages; n++) {
    for (const item of (await (await doc.getPage(n)).getTextContent()).items) {
      if ('str' in item) text += item.str + (item.hasEOL ? '\n' : '');
    }
  }
  await task.destroy();
  return text;
}

let ctx: LaunchedApp;
let exportDir: string;

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  exportDir = mkdtempSync(join(tmpdir(), 'cv-builder-themes-'));
  ctx = await launchWithFixtureProject({ exportDir });
  await ctx.window.getByTestId('nav-themes').click();
});

test.afterAll(async () => {
  await ctx.dispose();
  rmSync(exportDir, { recursive: true, force: true });
});

test('lists the three built-in themes and previews the selected one', async () => {
  const { window } = ctx;
  for (const id of ['minimal-ats', 'navy-executive', 'teal-sidebar']) {
    await expect(window.getByTestId(`theme-${id}`)).toBeVisible();
  }
  await window.getByTestId('theme-teal-sidebar').check();
  await expect(window.getByTestId('preview-status')).toHaveAttribute('data-status', 'ready', {
    timeout: 30_000,
  });
  await expect(window.getByTestId('preview-pages').locator('canvas').first()).toBeVisible();
});

test('exports theme B with the sidebar content (contact first in reading order)', async () => {
  const { window } = ctx;
  await window.getByTestId('nav-export').click();
  await expect(window.getByTestId('export-theme')).toHaveValue('teal-sidebar');
  await window.getByTestId('export-format-pdf').check();
  const fileName = (await window.getByTestId('export-filename').textContent()) ?? '';
  await window.getByTestId('export-run').click();
  await confirmDialog(window);
  await expect(window.getByTestId('export-result')).toHaveAttribute('data-verified', 'true', {
    timeout: 30_000,
  });

  const bytes = new Uint8Array(readFileSync(join(exportDir, fileName)));
  expect((await readPdfMetadata(bytes)).tagged).toBe(true);
  // Sidebar lines are narrow: normalize line breaks before matching phrases.
  const text = (await pdfText(bytes)).replace(/\s+/g, ' ');
  expect(text).toContain('CONTACT');
  expect(text).toContain('Data Quality Engineering (in progress)'); // short title in the sidebar
  expect(text.indexOf('CONTACT')).toBeLessThan(text.indexOf('PROFESSIONAL SUMMARY'));
  await window.getByTestId('nav-themes').click();
});

test('editing a theme creates a draft that drives the preview and rejects invalid values', async () => {
  const { window } = ctx;
  await window.getByTestId('theme-navy-executive').check();
  await expect(window.getByTestId('preview-status')).toHaveAttribute('data-status', 'ready', {
    timeout: 30_000,
  });

  await window.getByTestId('theme-color-accent').fill('#880000');
  await window.getByTestId('theme-font').selectOption('PT Serif');
  await expect(window.getByTestId('theme-navy-executive').locator('xpath=..')).toContainText(
    /unsaved|sin guardar|não salvas/,
  );
  await expect(window.getByTestId('preview-status')).toHaveAttribute('data-status', 'ready', {
    timeout: 30_000,
  });

  await window.getByTestId('theme-font-size').fill('40');
  await expect(window.getByRole('alert')).toBeVisible();
  await expect(window.getByTestId('theme-font-size')).toHaveValue('10.5');
});

test('warns about unreadable colors', async () => {
  const { window } = ctx;
  await window.getByTestId('theme-color-bannerText').fill('#1f3864');
  await expect(window.getByTestId('contrast-issues')).toBeVisible();
  await window.getByTestId('theme-color-bannerText').fill('#ffffff');
  await expect(window.getByTestId('contrast-issues')).toHaveCount(0);
});

test('saves the edited built-in theme as a new user theme folder', async () => {
  const { window } = ctx;
  await window.getByTestId('theme-save-as').click();
  await window.getByTestId('theme-new-name').fill('Navy rojo serif');
  await window.getByTestId('theme-save-new').click();

  await expect(window.getByTestId('theme-navy-rojo-serif')).toBeChecked();
  const manifestPath = join(ctx.userDataDir, 'themes', 'navy-rojo-serif', 'manifest.json');
  expect(existsSync(manifestPath)).toBe(true);
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
    font: string;
    tokens: { colors: { accent: string } };
  };
  expect(manifest.font).toBe('PT Serif');
  expect(manifest.tokens.colors.accent).toBe('#880000');
  // The built-in theme itself is unchanged and has no pending draft.
  await expect(window.getByTestId('theme-navy-executive').locator('xpath=..')).not.toContainText(
    /unsaved|sin guardar|não salvas/,
  );
});
