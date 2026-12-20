import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { launchApp } from './helpers/launch';

/** Interface language and appearance: chosen on the welcome screen or in Settings, kept by main (ADR 0018). */

const isDark = (window: Page) => window.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches);
const lang = (window: Page) => window.evaluate(() => document.documentElement.lang);
/** The saved preferences, or empty values while the file is not written yet (for expect.poll). */
const readPreferences = (dir: string): { language?: string; appearance?: string } => {
  try {
    return JSON.parse(readFileSync(join(dir, 'preferences.json'), 'utf8')) as {
      language: string;
      appearance: string;
    };
  } catch {
    return {};
  }
};

test('the welcome screen sets appearance and language at once, and both survive a restart', async () => {
  const userDataDir = mkdtempSync(join(tmpdir(), 'cv-builder-e2e-'));
  try {
    let ctx = await launchApp({ seed: null, userDataDir, realColorScheme: true });
    await expect(ctx.window.getByTestId('welcome')).toBeVisible();
    await expect(ctx.window.getByTestId('appearance-system')).toBeChecked();

    // Light first: on a computer already in dark mode, "dark" alone would prove nothing.
    await ctx.window.getByTestId('appearance-light').check();
    await expect.poll(() => isDark(ctx.window)).toBe(false);
    await ctx.window.getByTestId('appearance-dark').check();
    await expect.poll(() => isDark(ctx.window)).toBe(true);
    await ctx.window.getByTestId('ui-language').selectOption('en');
    await expect.poll(() => lang(ctx.window)).toBe('en');
    await expect(ctx.window.getByTestId('welcome-empty')).toHaveText('Start with an empty CV');
    // The UI changes before the file is written: wait for the file.
    await expect.poll(() => readPreferences(userDataDir)).toEqual({ language: 'en', appearance: 'dark' });
    await ctx.close();

    // Restart: both apply before anything is chosen again.
    ctx = await launchApp({ seed: null, userDataDir, realColorScheme: true });
    await expect(ctx.window.getByTestId('appearance-dark')).toBeChecked();
    expect(await isDark(ctx.window)).toBe(true);
    expect(await lang(ctx.window)).toBe('en');

    await ctx.window.getByTestId('appearance-light').check();
    await expect.poll(() => isDark(ctx.window)).toBe(false);
    await expect.poll(() => readPreferences(userDataDir).appearance).toBe('light');
    await ctx.close();
  } finally {
    rmSync(userDataDir, { recursive: true, force: true });
  }
});

test('Settings offers the same choices next to each other', async () => {
  const ctx = await launchApp({ realColorScheme: true });
  try {
    await ctx.window.getByTestId('welcome-import-candidate').click();
    await ctx.window.getByTestId('nav-settings').click();
    await ctx.window.getByTestId('appearance-light').check();
    await expect.poll(() => isDark(ctx.window)).toBe(false);
    await ctx.window.getByTestId('appearance-dark').check();
    await expect.poll(() => isDark(ctx.window)).toBe(true);
    await ctx.window.getByTestId('appearance-system').check();
    await expect(ctx.window.getByTestId('appearance-system')).toBeChecked();
    await expect.poll(() => readPreferences(ctx.userDataDir).appearance).toBe('system');
  } finally {
    await ctx.dispose();
  }
});

test('a language chosen before preferences moved to main is kept once and moved there', async () => {
  const ctx = await launchApp({ seed: null });
  try {
    await expect(ctx.window.getByTestId('welcome')).toBeVisible();
    await ctx.window.evaluate(() => {
      localStorage.setItem('cv-builder.uiLanguage', 'pt');
    });
    await ctx.window.reload();
    await expect(ctx.window.getByTestId('welcome')).toBeVisible();
    expect(await lang(ctx.window)).toBe('pt');
    await expect.poll(() => readPreferences(ctx.userDataDir).language).toBe('pt');
    expect(await ctx.window.evaluate(() => localStorage.getItem('cv-builder.uiLanguage'))).toBeNull();
  } finally {
    await ctx.dispose();
  }
});
