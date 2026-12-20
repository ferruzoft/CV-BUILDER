import { expect, test, type Locator, type Page } from '@playwright/test';
import { type LaunchedApp, launchWithFixtureProject, openMetadata } from './helpers/launch';

let ctx: LaunchedApp;

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  ctx = await launchWithFixtureProject();
});

test.afterAll(async () => {
  await ctx.dispose();
});

async function box(locator: Locator) {
  const b = await locator.boundingBox();
  if (!b) throw new Error('element not visible');
  return b;
}

/** Width of the first rendered page and of the pages area of a preview. */
async function pageWidths(window: Page, testId = 'preview') {
  const pages = window.getByTestId(`${testId}-pages`);
  return {
    page: (await box(pages.locator('canvas').first())).width,
    area: (await box(pages)).width,
  };
}

test('the window opens maximized', async () => {
  const maximized = await ctx.app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()
      .find((w) => w.isVisible())
      ?.isMaximized(),
  );
  expect(maximized).toBe(true);
});

test('a preview drawn while its tab was hidden fills the pane when shown again', async () => {
  const { window } = ctx;
  await window.getByTestId('aside-tab-translations').click();
  await window.getByTestId('locale-es').click(); // re-renders the hidden preview
  await window.getByTestId('aside-tab-preview').click();
  await expect(window.getByTestId('preview-status')).toHaveAttribute('data-status', 'ready', {
    timeout: 30_000,
  });
  await expect(async () => {
    const { page, area } = await pageWidths(window);
    expect(page).toBeGreaterThan(area - 12);
  }).toPass({ timeout: 10_000 });
});

test('previews zoom in and out, and the zoom is remembered', async () => {
  const { window } = ctx;
  const before = await pageWidths(window);
  await window.getByTestId('preview-zoom-in').click();
  await window.getByTestId('preview-zoom-in').click();
  await expect(window.getByTestId('preview-pages')).toHaveAttribute('data-zoom', '1.5');
  await expect(async () => {
    expect((await pageWidths(window)).page).toBeGreaterThan(before.page * 1.4);
  }).toPass({ timeout: 10_000 });
  // Wider than the pane: it scrolls horizontally instead of overflowing the layout.
  const scrolls = await window.getByTestId('preview-pages').evaluate((el) => el.scrollWidth > el.clientWidth);
  expect(scrolls).toBe(true);

  await window.getByTestId('nav-export').click();
  await expect(window.getByTestId('preview-pages')).toHaveAttribute('data-zoom', '1.5');
  await window.getByTestId('preview-zoom-reset').click();
  await expect(window.getByTestId('preview-pages')).toHaveAttribute('data-zoom', '1');
  await window.getByTestId('preview-zoom-out').click();
  await expect(window.getByTestId('preview-pages')).toHaveAttribute('data-zoom', '0.75');
  await window.getByTestId('preview-zoom-reset').click();
});

test('custom property rows are aligned and compact', async () => {
  const { window } = ctx;
  await window.getByTestId('export-format-pdf').check();
  await openMetadata(window);
  const key = await box(window.getByTestId('prop-key-0'));
  const check = await box(window.getByTestId('prop-pdf-0'));
  const remove = await box(window.getByTestId('prop-remove-0'));
  const center = (b: { y: number; height: number }) => b.y + b.height / 2;
  expect(Math.abs(center(check) - center(key))).toBeLessThan(4);
  expect(Math.abs(center(remove) - center(key))).toBeLessThan(4);
  expect(remove.height).toBeLessThan(key.height + 6); // the button label stays on one line
  const nextKey = await box(window.getByTestId('prop-key-1'));
  expect(nextKey.y - key.y).toBeLessThan(key.height + 16);
});

test('settings fields stay inside their card', async () => {
  const { window } = ctx;
  await window.getByTestId('nav-variants').click();
  const rating = await box(window.getByTestId('variant-rating'));
  const card = await box(window.getByRole('tabpanel').locator('.card').first());
  expect(rating.x + rating.width).toBeLessThanOrEqual(card.x + card.width + 0.5);
});

test('hovering a preview page shows a magnifier centred on the pointer, which can be turned off', async () => {
  const { window } = ctx;
  await window.getByTestId('nav-editor').click();
  await window.getByTestId('aside-tab-preview').click();
  await expect(window.getByTestId('preview-status')).toHaveAttribute('data-status', 'ready', {
    timeout: 30_000,
  });
  // "ready" stays on while the pages are redrawn for a new pane width: wait until the drawing settles.
  const pages = window.getByTestId('preview-pages');
  await expect(pages).toHaveAttribute('data-rendered', /\|/);
  const lens = window.getByTestId('preview-lens-view');
  let x = 0;
  let y = 0;
  // A redraw that replaces the canvases under a still pointer hides the lens until the next move, as a
  // user's next move would show it again: hover again if that happened.
  await expect(async () => {
    const page = await box(pages.locator('canvas').first());
    x = page.x + page.width * 0.3;
    y = page.y + page.height * 0.12;
    await window.mouse.move(x, y);
    await window.mouse.move(x + 2, y + 2);
    await expect(lens).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
  const lensBox = await box(lens);
  expect(Math.abs(lensBox.x + lensBox.width / 2 - (x + 2))).toBeLessThan(3);
  expect(Math.abs(lensBox.y + lensBox.height / 2 - (y + 2))).toBeLessThan(3);
  // It shows the page enlarged (dark text pixels), not an empty box.
  const inked = await lens.locator('canvas').evaluate((c: HTMLCanvasElement) => {
    const data = c.getContext('2d')?.getImageData(0, 0, c.width, c.height).data ?? new Uint8ClampedArray();
    let dark = 0;
    for (let i = 0; i < data.length; i += 4) if ((data[i] ?? 255) < 128) dark++;
    return dark;
  });
  expect(inked).toBeGreaterThan(50);

  await window.mouse.move(5, 5); // off the document
  await expect(lens).toBeHidden();

  await window.getByTestId('preview-lens').click();
  await expect(window.getByTestId('preview-lens')).toHaveAttribute('aria-pressed', 'false');
  await window.mouse.move(x, y);
  await window.mouse.move(x + 2, y + 2);
  await expect(lens).toBeHidden();
  await window.getByTestId('preview-lens').click();
  await expect(window.getByTestId('preview-lens')).toHaveAttribute('aria-pressed', 'true');
});
