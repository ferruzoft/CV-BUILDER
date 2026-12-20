import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import {
  JSON_RESUME_FIXTURE_PATH,
  launchApp,
  launchWithFixtureProject,
  type LaunchedApp,
} from './helpers/launch';

/** Home screen, first-run setup, the tour offer and the guided tour, the localized menu (ADR 0019). */

const TOUR_LENGTH = 11;
const JSON_RESUME_NAME = (
  JSON.parse(readFileSync(JSON_RESUME_FIXTURE_PATH, 'utf8')) as { basics: { name: string } }
).basics.name;

const tutorialDone = (dir: string): boolean | undefined => {
  try {
    return (JSON.parse(readFileSync(join(dir, 'preferences.json'), 'utf8')) as { tutorialDone?: boolean })
      .tutorialDone;
  } catch {
    return undefined;
  }
};

const menuLabels = (app: ElectronApplication) =>
  app.evaluate(({ Menu }) => Menu.getApplicationMenu()?.items.map((item) => item.label) ?? []);

const clickMenuItem = (app: ElectronApplication, id: string) =>
  app.evaluate(({ Menu }, itemId) => {
    Menu.getApplicationMenu()?.getMenuItemById(itemId)?.click();
  }, id);

/** The bubble is fully inside the window and, when a step points at something, that thing is highlighted. */
async function expectStepOnScreen(window: Page, targeted: boolean) {
  const bubble = await window.getByTestId('tour-bubble').boundingBox();
  const size = await window.evaluate(() => ({ width: innerWidth, height: innerHeight }));
  expect(bubble).not.toBeNull();
  if (!bubble) return;
  expect(bubble.x).toBeGreaterThanOrEqual(0);
  expect(bubble.y).toBeGreaterThanOrEqual(0);
  expect(bubble.x + bubble.width).toBeLessThanOrEqual(size.width + 1);
  expect(bubble.y + bubble.height).toBeLessThanOrEqual(size.height + 1);
  if (targeted) await expect(window.getByTestId('tour-spotlight')).toBeVisible();
}

async function relaunch(dir: string) {
  return launchApp({ userDataDir: dir, intro: true });
}

test.describe.configure({ mode: 'serial' });

test('first run: language and appearance first, then how to begin, then the whole tour once', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'cv-builder-e2e-'));
  let ctx: LaunchedApp | null = null;
  try {
    ctx = await launchApp({ userDataDir: dir, intro: true });
    const { window, app } = ctx;
    await expect(window.getByTestId('welcome-setup')).toBeVisible();
    // The language chosen here changes the whole app at once, native menu included.
    await window.getByTestId('ui-language').selectOption('en');
    await expect(window.getByTestId('welcome-setup-continue')).toHaveText('Continue');
    await expect.poll(() => menuLabels(app)).toEqual(expect.arrayContaining(['File', 'Edit', 'Help']));
    await window.getByTestId('ui-language').selectOption('es');
    await expect.poll(() => menuLabels(app)).toEqual(expect.arrayContaining(['Archivo', 'Edición', 'Ayuda']));
    await window.getByTestId('welcome-setup-continue').click();

    await expect(window.getByTestId('welcome')).toContainText('Paso 2 de 2');
    await window.getByTestId('welcome-import-candidate').click();
    await expect(window.getByTestId('tour-offer')).toBeVisible();
    await window.getByTestId('tour-offer-start').click();

    const seen: string[] = [];
    for (let i = 0; i < TOUR_LENGTH; i++) {
      const tour = window.getByTestId('tour');
      await expect(window.getByTestId('tour-progress')).toHaveText(
        `${String(i + 1)} de ${String(TOUR_LENGTH)}`,
      );
      const step = (await tour.getAttribute('data-step')) ?? '';
      seen.push(step);
      await expectStepOnScreen(window, i > 0);
      await window.getByTestId('tour-next').click();
    }
    expect(new Set(seen).size).toBe(TOUR_LENGTH);
    await expect(window.getByTestId('tour')).toHaveCount(0);
    // It ends on Home, and is never offered again.
    await expect(window.getByTestId('nav-home')).toHaveAttribute('aria-current', 'page');
    await expect.poll(() => tutorialDone(dir)).toBe(true);
    await ctx.close();

    ctx = await relaunch(dir);
    const again = ctx;
    await expect(again.window.getByTestId('nav-editor')).toBeVisible();
    // The menu starts in the saved language, before the page asks for anything.
    await expect
      .poll(() => menuLabels(again.app))
      .toEqual(expect.arrayContaining(['Archivo', 'Edición', 'Ayuda']));
    await again.window.waitForTimeout(800);
    await expect(again.window.getByTestId('tour-offer')).toHaveCount(0);
  } finally {
    await ctx?.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});

test('once done, a new start without a CV goes straight to the welcome screen (no setup step)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'cv-builder-e2e-'));
  writeFileSync(
    join(dir, 'preferences.json'),
    JSON.stringify({ language: 'en', appearance: 'system', tutorialDone: true }),
  );
  const ctx = await launchApp({ userDataDir: dir, intro: true, seed: null });
  try {
    await expect(ctx.window.getByTestId('welcome')).toBeVisible();
    await expect(ctx.window.getByTestId('welcome-setup')).toHaveCount(0);
  } finally {
    await ctx.dispose();
  }
});

test('"Not now" asks again next time; "Don\'t show again" never does', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'cv-builder-e2e-'));
  let ctx: LaunchedApp | null = null;
  try {
    ctx = await launchApp({ userDataDir: dir, intro: true });
    await ctx.window.getByTestId('welcome-setup-continue').click();
    await ctx.window.getByTestId('welcome-import-candidate').click();
    await ctx.window.getByTestId('tour-offer-later').click();
    await expect(ctx.window.getByTestId('tour-offer')).toHaveCount(0);
    await ctx.close();
    expect(tutorialDone(dir)).not.toBe(true);

    ctx = await relaunch(dir);
    await expect(ctx.window.getByTestId('tour-offer')).toBeVisible();
    // Escape is "not now" too.
    await ctx.window.keyboard.press('Escape');
    await expect(ctx.window.getByTestId('tour-offer')).toHaveCount(0);
    await ctx.close();

    ctx = await relaunch(dir);
    await ctx.window.getByTestId('tour-offer-never').click();
    await expect.poll(() => tutorialDone(dir)).toBe(true);
    await ctx.close();

    ctx = await relaunch(dir);
    await expect(ctx.window.getByTestId('nav-editor')).toBeVisible();
    await ctx.window.waitForTimeout(800);
    await expect(ctx.window.getByTestId('tour-offer')).toHaveCount(0);
  } finally {
    await ctx?.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});

test('the tour can be repeated from Settings, Home and Help → Tutorial; Tab stays in it, Escape ends it', async () => {
  const ctx = await launchWithFixtureProject();
  try {
    const { window, app } = ctx;
    await expect(window.getByTestId('tour-offer')).toHaveCount(0);

    await window.getByTestId('nav-settings').click();
    await window.getByTestId('settings-tutorial').click();
    await expect(window.getByTestId('tour')).toHaveAttribute('data-step', 'welcome');
    // A click on the dialog's text (not a control) must not break the keyboard rules.
    await window.getByTestId('tour-bubble').locator('h2').click();
    await window.keyboard.press('Tab');
    expect(
      await window.evaluate(() => document.activeElement?.closest('[data-testid="tour-bubble"]') !== null),
    ).toBe(true);
    for (let i = 0; i < 8; i++) {
      await window.keyboard.press('Tab');
      expect(
        await window.evaluate(() => document.activeElement?.closest('[data-testid="tour-bubble"]') !== null),
      ).toBe(true);
    }
    await window.getByTestId('tour-bubble').locator('h2').click();
    await window.keyboard.press('Escape');
    await expect(window.getByTestId('tour')).toHaveCount(0);
    // Focus goes back to the button that opened the tour.
    await expect(window.getByTestId('settings-tutorial')).toBeFocused();

    await window.getByTestId('nav-home').click();
    await window.getByTestId('home-tutorial').click();
    await window.getByTestId('tour-next').click();
    await expect(window.getByTestId('tour')).toHaveAttribute('data-step', 'navigation');
    await window.getByTestId('tour-back').click();
    await expect(window.getByTestId('tour')).toHaveAttribute('data-step', 'welcome');
    await window.getByTestId('tour-skip').click();
    await expect(window.getByTestId('tour')).toHaveCount(0);

    await clickMenuItem(app, 'app-tutorial');
    await expect(window.getByTestId('tour')).toBeVisible();
    await window.keyboard.press('Escape');
  } finally {
    await ctx.dispose();
  }
});

test('Home: File → Home opens it; starting another CV asks first and keeps a backup', async () => {
  const ctx = await launchWithFixtureProject();
  try {
    const { window, app } = ctx;
    await clickMenuItem(app, 'app-home');
    await expect(window.getByTestId('nav-home')).toHaveAttribute('aria-current', 'page');
    await expect(window.getByTestId('home-summary')).toContainText('Ana Lucía Ejemplo Núñez');

    await window.getByTestId('home-continue').click();
    await expect(window.getByTestId('nav-editor')).toHaveAttribute('aria-current', 'page');

    await window.getByTestId('nav-home').click();
    await window.getByTestId('home-empty').click();
    await expect(window.getByTestId('home-replace-confirm')).toBeVisible();
    await window.getByTestId('home-replace-no').click();
    await expect(window.getByTestId('home-replace-confirm')).toHaveCount(0);
    expect(ctx.readProject().profile.name).toBe('Ana Lucía Ejemplo Núñez');

    await window.getByTestId('home-empty').click();
    await window.getByTestId('home-replace-yes').click();
    await expect(window.getByTestId('nav-editor')).toHaveAttribute('aria-current', 'page');
    await expect.poll(() => ctx.readProject().profile.name).toBe('');
    // The backup made by "start empty" itself (the session's daily copy would not count).
    const backups = join(ctx.userDataDir, 'data', 'backups');
    expect(existsSync(backups) && readdirSync(backups).some((n) => n.startsWith('cv-before-new-'))).toBe(
      true,
    );
  } finally {
    await ctx.dispose();
  }
});

test('Home: importing another file replaces the CV only when a file is chosen', async () => {
  const cancelled = await launchWithFixtureProject({ openFile: ':cancel' });
  try {
    const { window } = cancelled;
    await window.getByTestId('nav-home').click();
    await window.getByTestId('home-import').click();
    await window.getByTestId('home-replace-yes').click();
    // Nothing picked: still on Home, same CV.
    await window.waitForTimeout(500);
    await expect(window.getByTestId('nav-home')).toHaveAttribute('aria-current', 'page');
    expect(cancelled.readProject().profile.name).toBe('Ana Lucía Ejemplo Núñez');
  } finally {
    await cancelled.dispose();
  }

  const picked = await launchWithFixtureProject({ openFile: JSON_RESUME_FIXTURE_PATH });
  try {
    const { window } = picked;
    await window.getByTestId('nav-home').click();
    await window.getByTestId('home-import').click();
    await window.getByTestId('home-replace-yes').click();
    await expect(window.getByTestId('nav-editor')).toHaveAttribute('aria-current', 'page');
    await expect.poll(() => picked.readProject().profile.name).toBe(JSON_RESUME_NAME);
    const backups = join(picked.userDataDir, 'data', 'backups');
    expect(readdirSync(backups).some((n) => n.startsWith('cv-before-import-'))).toBe(true);
  } finally {
    await picked.dispose();
  }
});
