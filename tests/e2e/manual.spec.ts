import { expect, test, type Page } from '@playwright/test';
import { launchApp, type LaunchedApp } from './helpers/launch';

/** The illustrated user manual in its own window (ADR 0027). */

test.describe.configure({ mode: 'serial' });

let ctx: LaunchedApp;

test.beforeAll(async () => {
  ctx = await launchApp({ seed: null });
});
test.afterAll(async () => {
  await ctx.dispose();
});

const manualWindows = () => ctx.app.windows().filter((w) => w.url().endsWith('#manual'));

async function manualWindow(): Promise<Page> {
  await expect.poll(() => manualWindows().length).toBe(1);
  const found = manualWindows()[0];
  if (!found) throw new Error('No manual window.');
  return found;
}

/** Every picture in the chapter shown has loaded. */
async function picturesLoaded(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const imgs = [...document.querySelectorAll<HTMLImageElement>('#manual-content img')];
    await Promise.all(imgs.map((img) => img.decode().catch(() => undefined)));
    return imgs.filter((img) => img.naturalWidth > 0).length;
  });
}

test('opens from the welcome screen, in the interface language, with its pictures and only its own bridge', async () => {
  const { window } = ctx;
  await window.getByTestId('ui-language').selectOption('es');
  await window.getByTestId('welcome-manual').click();
  const manual = await manualWindow();
  await expect(manual.getByTestId('manual')).toHaveAttribute('data-language', 'es');
  await expect(manual.locator('.manual__chapter')).toHaveCount(9);
  await expect(manual.getByTestId('manual-content')).toHaveAttribute('data-chapter', '01-first-steps');
  await expect(manual.locator('#manual-content h1')).toHaveText('Primeros pasos');
  expect(await picturesLoaded(manual)).toBe(2);
  expect(
    await manual.evaluate(() => ({
      manualApi: Object.keys((window as { manualApi?: object }).manualApi ?? {}).sort(),
      cvApi: 'cvApi' in window,
    })),
  ).toEqual({ manualApi: ['current', 'onShow', 'openExternal'], cvApi: false });
});

test('moves between chapters, searches, and switches language', async () => {
  const manual = await manualWindow();
  await manual.getByTestId('manual-chapter-06-export').click();
  await expect(manual.getByTestId('manual-content')).toHaveAttribute('data-chapter', '06-export');
  expect(await picturesLoaded(manual)).toBe(3);
  await manual.getByTestId('manual-next').click();
  await expect(manual.getByTestId('manual-content')).toHaveAttribute('data-chapter', '07-data');
  await manual.getByTestId('manual-prev').click();
  await expect(manual.getByTestId('manual-content')).toHaveAttribute('data-chapter', '06-export');

  await manual.getByTestId('manual-search').fill('lupa');
  await expect(manual.locator('.manual__chapter')).toHaveCount(1);
  await expect(manual.getByTestId('manual-chapter-03-preview')).toBeVisible();
  await manual.getByTestId('manual-search').fill('');

  await manual.getByTestId('manual-lang-pt').click();
  await expect(manual.locator('#manual-content h1')).toHaveText('Exportar');
  await expect(manual.getByTestId('manual-chapter-01-first-steps')).toHaveText('Primeiros passos');
  expect(await picturesLoaded(manual)).toBe(3);
});

test('Help → User Manual and the Home button reuse the window', async () => {
  const { app, window } = ctx;
  await app.evaluate(({ Menu }) => {
    Menu.getApplicationMenu()?.getMenuItemById('app-manual')?.click();
  });
  const manual = await manualWindow();
  // Opened again: back at the start, in the interface language.
  await expect(manual.getByTestId('manual-content')).toHaveAttribute('data-chapter', '01-first-steps');
  await expect(manual.getByTestId('manual')).toHaveAttribute('data-language', 'es');
  await window.getByTestId('welcome-empty').click();
  await window.getByTestId('nav-home').click();
  await window.getByTestId('home-manual').click();
  await expect.poll(() => manualWindows().length).toBe(1);
});

test('closes together with the main window', async () => {
  const other = await launchApp({ seed: null });
  try {
    await other.window.getByTestId('welcome-manual').dblclick();
    await expect.poll(() => other.app.windows().filter((w) => w.url().endsWith('#manual')).length).toBe(1);
    const closed = other.app.waitForEvent('close');
    await other.app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()
        .find((w) => w.isVisible() && !w.webContents.getURL().includes('#'))
        ?.close();
    });
    await closed;
  } finally {
    await other.dispose();
  }
});
