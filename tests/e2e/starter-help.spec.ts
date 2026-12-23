import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import JSZip from 'jszip';
import { expect, test } from '@playwright/test';
import { launchApp, launchWithFixtureProject } from './helpers/launch';

/** The import starter kit and the help tips on technical terms (ADR 0023). */

test('the welcome screen gives a starter kit in the interface language, and its example imports', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'cv-builder-kit-'));
  const example = join(dir, 'cv-example.json');
  const ctx = await launchApp({ seed: null, exportDir: dir, openFile: example });
  try {
    const { window } = ctx;
    await window.getByTestId('ui-language').selectOption('es');
    await window.getByTestId('starter-kit').click();
    await expect(window.getByTestId('starter-kit-result')).toHaveAttribute('data-kind', 'ok');

    const zip = await JSZip.loadAsync(readFileSync(join(dir, 'cv-builder-starter-es.zip')));
    expect(Object.keys(zip.files).sort()).toEqual(['AI-PROMPT.md', 'README.md', 'cv-example.json']);
    expect(await zip.file('README.md')?.async('string')).toContain('**Importar archivo JSON…**');
    writeFileSync(example, (await zip.file('cv-example.json')?.async('string')) ?? '');

    // The example is exactly what the import expects.
    await window.getByTestId('welcome-import-file').click();
    await expect(window.getByTestId('nav-editor')).toBeVisible();
    const saved = ctx.readProject();
    expect(saved.profile.name).toBe('Valeria Example Torres');
    await window.getByTestId('nav-home').click();
    await expect(window.getByTestId('starter-kit')).toBeVisible();
  } finally {
    await ctx.dispose();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('help tips explain technical terms, by mouse and by keyboard, in the interface language', async () => {
  const ctx = await launchWithFixtureProject();
  try {
    const { window } = ctx;
    await window.getByTestId('nav-export').click();
    await window.getByTestId('export-tab-ats').click();
    const ats = window.getByTestId('help-ats');
    await expect(ats).toHaveAttribute('aria-expanded', 'false');
    await ats.click();
    await expect(window.getByTestId('help-ats-text')).toContainText('ATS');
    // A click elsewhere (on the screen title, which does nothing) closes it.
    await window.locator('.app-main__title').hover();
    await window.mouse.down();
    await window.mouse.up();
    await expect(ats).toHaveAttribute('aria-expanded', 'false');
    await expect(window.getByTestId('help-ats-text')).toHaveText('');

    // Keyboard: Enter opens, Escape closes, focus stays on the button.
    const template = window.getByTestId('help-filenameTemplate');
    await template.focus();
    await window.keyboard.press('Enter');
    await expect(window.getByTestId('help-filenameTemplate-text')).toContainText('{nombre}');
    await window.keyboard.press('Escape');
    await expect(template).toHaveAttribute('aria-expanded', 'false');
    await expect(template).toBeFocused();

    // In Spanish too, and with an accessible name that says which term it explains.
    await window.getByTestId('nav-settings').click();
    await window.getByTestId('ui-language').selectOption('es');
    await window.getByTestId('nav-export').click();
    await expect(window.getByTestId('help-jsonResume')).toHaveAttribute('aria-label', 'Ayuda: JSON Resume');
    await window.getByTestId('help-jsonResume').click();
    await expect(window.getByTestId('help-jsonResume-text')).toContainText('estándar abierto');
  } finally {
    await ctx.dispose();
  }
});

test('at the smallest window every help bubble stays inside the window, and no panel scrolls sideways', async () => {
  const ctx = await launchWithFixtureProject();
  try {
    const { app, window } = ctx;
    await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows().find((w) => w.isVisible());
      win?.unmaximize();
      win?.setSize(1024, 640);
    });
    await expect
      .poll(() => window.evaluate(() => document.documentElement.clientWidth))
      .toBeLessThanOrEqual(1024);
    const seen = new Set<string>();

    const checkVisibleTips = async () => {
      const buttons = window.locator('button.help-tip__button:visible');
      for (let i = 0; i < (await buttons.count()); i++) {
        const button = buttons.nth(i);
        const topic = ((await button.getAttribute('data-testid')) ?? '').replace(/^help-/, '');
        await button.scrollIntoViewIfNeeded();
        await button.click();
        const bubble = window.getByTestId(`help-${topic}-bubble`);
        await expect(bubble).toBeVisible();
        const fits = await bubble.evaluate((el) => {
          const r = el.getBoundingClientRect();
          return (
            r.left >= 0 &&
            r.top >= 0 &&
            r.right <= document.documentElement.clientWidth &&
            r.bottom <= document.documentElement.clientHeight
          );
        });
        expect(fits, `bubble of ${topic} inside the window`).toBe(true);
        const sideways = await window.evaluate(() =>
          [...document.querySelectorAll('*')]
            .filter((el) => /(auto|scroll)/.test(getComputedStyle(el).overflowX))
            // The preview's pages scroll sideways by design when zoomed in.
            .filter((el) => !el.classList.contains('preview__pages'))
            .filter((el) => el.scrollWidth > el.clientWidth + 1)
            .map((el) => el.className),
        );
        expect(sideways, `no panel scrolls sideways with ${topic} open`).toEqual([]);
        await window.keyboard.press('Escape');
        await expect(bubble).toBeHidden();
        seen.add(topic);
      }
    };

    const visits: [string, string[]][] = [
      ['nav-editor', []],
      ['nav-export', ['export-tab-preview', 'export-tab-parser', 'export-tab-ats']],
      ['nav-variants', ['variant-tab-settings', 'variant-tab-offer']],
      ['nav-themes', []],
      ['nav-settings', []],
    ];
    for (const [screen, tabs] of visits) {
      await window.getByTestId(screen).click();
      await checkVisibleTips();
      for (const tab of tabs) {
        await window.getByTestId(tab).click();
        await checkVisibleTips();
      }
    }
    expect([...seen].sort()).toEqual(
      [
        'ats',
        'atsText',
        'backups',
        'contentLanguage',
        'cvBuilderJson',
        'filenameTemplate',
        'fonts',
        'jsonResume',
        'metadata',
        'offer',
        'parser',
        'projectZip',
        'targetRole',
      ].sort(),
    );
  } finally {
    await ctx.dispose();
  }
});
