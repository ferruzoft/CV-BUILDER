import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { FIXTURE_PATH, launchWithFixtureProject } from './helpers/launch';

/** Sharing themes: export one as a zip, import it (never replacing a theme), delete it (ADR 0021). */

test.describe.configure({ mode: 'serial' });

const exportDir = mkdtempSync(join(tmpdir(), 'cv-builder-theme-share-'));
const zipPath = join(exportDir, 'navy-executive.cvtheme.zip');

test.afterAll(() => {
  rmSync(exportDir, { recursive: true, force: true });
});

test('a built-in theme can be exported as a zip to share it', async () => {
  const ctx = await launchWithFixtureProject({ exportDir });
  try {
    const { window } = ctx;
    await window.getByTestId('nav-themes').click();
    await window.getByTestId('theme-navy-executive').check();
    await window.getByTestId('theme-export').click();
    await expect(window.getByRole('status').filter({ hasText: 'navy-executive.cvtheme.zip' })).toBeVisible();
    expect(existsSync(zipPath)).toBe(true);
  } finally {
    await ctx.dispose();
  }
});

test('importing it adds a copy (the id is taken), which can then be deleted', async () => {
  const ctx = await launchWithFixtureProject({ openFile: zipPath });
  try {
    const { window } = ctx;
    window.on('dialog', (d) => void d.accept());
    await window.getByTestId('nav-themes').click();
    await window.getByTestId('themes-import').click();
    const result = window.getByTestId('themes-import-result');
    await expect(result).toHaveAttribute('data-kind', 'ok');
    await expect(result).toContainText('navy-executive');
    // The built-in theme is untouched; the copy is a user theme with its own id.
    await expect(window.getByTestId('theme-navy-executive')).toBeVisible();
    await window.getByTestId('theme-navy-executive-2').check();
    expect(readdirSync(join(ctx.userDataDir, 'themes'))).toEqual(['navy-executive-2']);

    await window.getByTestId('theme-delete').click();
    await expect(window.getByTestId('theme-navy-executive-2')).toHaveCount(0);
    expect(readdirSync(join(ctx.userDataDir, 'themes'))).toEqual([]);
  } finally {
    await ctx.dispose();
  }
});

test('a file that is not a theme is refused with the reason', async () => {
  const ctx = await launchWithFixtureProject({ openFile: FIXTURE_PATH });
  try {
    const { window } = ctx;
    await window.getByTestId('nav-themes').click();
    await window.getByTestId('themes-import').click();
    await expect(window.getByTestId('themes-import-result')).toHaveAttribute('data-kind', 'error');
    expect(
      existsSync(join(ctx.userDataDir, 'themes')) ? readdirSync(join(ctx.userDataDir, 'themes')) : [],
    ).toEqual([]);
  } finally {
    await ctx.dispose();
  }
});
