import { expect, test, type Page } from '@playwright/test';
import { launchWithFixtureProject, type LaunchedApp } from './helpers/launch';

/** The CV preview in its own window, kept in step with the main window (ADR 0025). */

test.describe.configure({ mode: 'serial' });

let ctx: LaunchedApp;

test.beforeAll(async () => {
  ctx = await launchWithFixtureProject();
});
test.afterAll(async () => {
  await ctx.dispose();
});

/** The preview window, once it exists (the hidden print window is another window: never count on order). */
async function previewWindow(): Promise<Page> {
  let found: Page | undefined;
  await expect
    .poll(() => {
      found = ctx.app.windows().find((w) => w.url().endsWith('#preview'));
      return found !== undefined;
    })
    .toBe(true);
  if (!found) throw new Error('No preview window.');
  return found;
}

const previewWindows = () => ctx.app.windows().filter((w) => w.url().endsWith('#preview')).length;

test('opens from the editor and shows the active variant with only its own small bridge', async () => {
  const { window } = ctx;
  await window.getByTestId('nav-editor').click();
  await window.getByTestId('preview-open-window').click();
  const preview = await previewWindow();
  await expect(preview.getByTestId('preview-window')).toHaveAttribute('data-panes', '1');
  await expect(preview.getByTestId('preview-window-0-status')).toHaveAttribute('data-status', 'ready', {
    timeout: 30_000,
  });
  await expect(preview.getByTestId('preview-window-0-pages')).toHaveAttribute('data-rendered', /\|A4\|en\|/);
  expect(
    await preview.evaluate(() => ({
      previewApi: Object.keys((window as { previewApi?: object }).previewApi ?? {}).sort(),
      cvApi: 'cvApi' in window,
    })),
  ).toEqual({ previewApi: ['currentContent', 'onContent', 'renderPreview'], cvApi: false });
});

test('follows the main window: content language, variant settings and unsaved theme changes', async () => {
  const { window } = ctx;
  const preview = await previewWindow();
  const pages = preview.getByTestId('preview-window-0-pages');

  await window.getByTestId('locale-es').click();
  await expect(pages).toHaveAttribute('data-rendered', /\|es\|/, { timeout: 30_000 });

  await window.getByTestId('nav-variants').click();
  await window.getByTestId('variant-page').selectOption('Letter');
  await expect(pages).toHaveAttribute('data-rendered', /\|Letter\|es\|/, { timeout: 30_000 });

  // An unsaved theme change (the largest top and bottom margins) adds pages in the window too…
  const before = Number(await pages.getAttribute('data-page-count'));
  await window.getByTestId('nav-themes').click();
  await window.getByTestId('theme-margin-top').fill('60');
  await window.getByTestId('theme-margin-bottom').fill('60');
  await expect
    .poll(async () => Number(await pages.getAttribute('data-page-count')), { timeout: 30_000 })
    .toBeGreaterThan(before);
  // …and discarding it brings the theme's own layout back, there too (the rest of the test, and anyone watching
  // it run, see the normal margins: the 60 mm ones made the CV look sunk and centred).
  await window.getByTestId('theme-discard').click();
  await expect
    .poll(async () => Number(await pages.getAttribute('data-page-count')), { timeout: 30_000 })
    .toBe(before);

  // An unsaved text edit in the editor: a much longer summary adds pages again.
  const baseline = before;
  await window.getByTestId('nav-editor').click();
  await window.getByTestId('tree-summary').click();
  const card = window.getByTestId('item-summary');
  if ((await card.locator('details').getAttribute('open')) === null) await card.locator('summary').click();
  await window.locator('[id="f__summary__summary__text__-"]').fill('Resumen largo de prueba. '.repeat(300));
  await expect
    .poll(async () => Number(await pages.getAttribute('data-page-count')), { timeout: 30_000 })
    .toBeGreaterThan(baseline);
});

test('fits the window: no zoom or magnifier, pages that keep their width, and opening it again reuses it', async () => {
  const { app, window } = ctx;
  const preview = await previewWindow();
  await expect(preview.getByTestId('preview-window-0-zoom-in')).toHaveCount(0);
  await expect(preview.getByTestId('preview-window-0-lens')).toHaveCount(0);
  const pages = preview.getByTestId('preview-window-0-pages');
  await expect(pages).toHaveAttribute('data-zoom', '1');

  // The width of the drawn pages and of the window's content: equal give or take the borders and scroll bar.
  const widths = () =>
    pages.evaluate((el) => ({
      page: el.querySelector('canvas')?.getBoundingClientRect().width ?? 0,
      area: el.clientWidth,
    }));
  const fits = async () => {
    const w = await widths();
    return w.page > 0 && w.page <= w.area && w.area - w.page < 24;
  };
  await expect.poll(fits, { timeout: 30_000 }).toBe(true);
  // It stays so: the drawing used to widen its own column and grow without end (reported by the user).
  const settled = (await widths()).page;
  await preview.waitForTimeout(1500);
  expect((await widths()).page).toBe(settled);

  // A wider and a narrower window: the pages follow and still fit.
  for (const width of [1100, 600]) {
    await app.evaluate(({ BrowserWindow }, w) => {
      const win = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().endsWith('#preview'));
      win?.setSize(w, 900);
    }, width);
    await expect.poll(fits, { timeout: 30_000 }).toBe(true);
  }

  await window.getByTestId('preview-open-window').click();
  await expect.poll(previewWindows).toBe(1);
});

test('from Compare it shows both variants side by side', async () => {
  const { window } = ctx;
  await window.getByTestId('nav-variants').click();
  await window.getByTestId('variant-duplicate').click();
  await window.getByTestId('variant-tab-compare').click();
  await window.getByTestId('compare-a-open-window').click();
  const preview = await previewWindow();
  await expect(preview.getByTestId('preview-window')).toHaveAttribute('data-panes', '2');
  await expect(preview.getByTestId('preview-window-1-status')).toHaveAttribute('data-status', 'ready', {
    timeout: 30_000,
  });
  expect(previewWindows()).toBe(1);

  // Comparing with another variant: the window follows the tab.
  await window.getByTestId('variant-tab-settings').click();
  await window.getByTestId('variant-duplicate').click();
  await window.getByTestId('variant-name').fill('Third');
  await window.getByTestId('variant-tab-compare').click();
  const compareWith = window.getByTestId('compare-with');
  const options = await compareWith.locator('option').allTextContents();
  const checked = await compareWith.locator('option:checked').textContent();
  const target = options.find((o) => o !== checked);
  expect(target).toBeDefined();
  await compareWith.selectOption({ label: target ?? '' });
  await expect(preview.locator('#preview-window-1-title')).toHaveText(`${target ?? ''} · en`);
});

test('from Export it follows the language chosen there', async () => {
  const { window } = ctx;
  await window.getByTestId('nav-export').click();
  await window.getByTestId('export-tab-preview').click();
  await window.getByTestId('preview-open-window').click();
  const preview = await previewWindow();
  await expect(preview.getByTestId('preview-window')).toHaveAttribute('data-panes', '1');
  await window.getByTestId('export-locale').selectOption('pt');
  await expect(preview.getByTestId('preview-window-0-pages')).toHaveAttribute('data-rendered', /\|pt\|/, {
    timeout: 30_000,
  });
});

test('View → Preview in window opens it again after it was closed', async () => {
  const preview = await previewWindow();
  await preview.close();
  await expect.poll(previewWindows).toBe(0);
  await ctx.app.evaluate(({ Menu }) => {
    Menu.getApplicationMenu()?.getMenuItemById('app-preview-window')?.click();
  });
  await expect.poll(previewWindows).toBe(1);
});

test('a double click opens one window, and it closes together with the main window', async () => {
  const other = await launchWithFixtureProject();
  try {
    await other.window.getByTestId('nav-editor').click();
    // A double click asks twice while the window is being created: still one window (found in review).
    await other.window.getByTestId('preview-open-window').dblclick();
    const count = () => other.app.windows().filter((w) => w.url().endsWith('#preview')).length;
    await expect.poll(count).toBe(1);
    await other.window.waitForTimeout(1000);
    expect(count()).toBe(1);
    const closed = other.app.waitForEvent('close');
    await other.app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()
        .find((w) => w.isVisible() && !w.webContents.getURL().endsWith('#preview'))
        ?.close();
    });
    await closed; // the app quits: no window was left behind to keep it running
  } finally {
    await other.dispose();
  }
});
