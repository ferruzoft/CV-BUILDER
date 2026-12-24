/**
 * Runs in its own app instance: a blocked navigation leaves Playwright waiting
 * for a navigation that never completes, which would disturb other tests.
 */
import { expect, test } from '@playwright/test';
import { launchWithFixtureProject, recordExternalLinks, type LaunchedApp } from './helpers/launch';

let ctx: LaunchedApp;

test.beforeAll(async () => {
  ctx = await launchWithFixtureProject();
});

test.afterAll(async () => {
  await ctx.dispose();
});

test('window.open opens neither a window nor the browser, from the editor or the preview window', async () => {
  // A page that was taken over must not carry the CV out in an address (SA-20261223-13).
  const opened = await recordExternalLinks(ctx.app);
  await ctx.window.getByTestId('nav-editor').click();
  await ctx.window.getByTestId('preview-open-window').click();
  const previewWindow = () => ctx.app.windows().find((w) => w.url().endsWith('#preview'));
  await expect.poll(() => previewWindow() !== undefined).toBe(true);
  const preview = previewWindow();
  if (!preview) throw new Error('No preview window.');

  for (const page of [ctx.window, preview]) {
    const denied = await page.evaluate(() => {
      const link = document.createElement('a');
      link.href = 'https://example.com/?from=link';
      link.target = '_blank';
      document.body.append(link);
      link.click();
      link.remove();
      return window.open('https://example.com/?from=open') === null;
    });
    expect(denied).toBe(true);
    // Time for main to act on both requests, if it were going to.
    await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 300)));
  }
  expect(await opened()).toEqual([]);
  // The two windows of this test; the hidden print window comes and goes.
  const visible = await ctx.app.evaluate(
    ({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((w) => w.isVisible()).length,
  );
  expect(visible).toBe(2);
});

test('navigation to a foreign origin is blocked', async () => {
  const navigations = await ctx.app.evaluate(async ({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows().find(
      (w) => w.webContents.getURL() === 'app://cv-builder/index.html',
    );
    if (!win) throw new Error('no window');
    const before = win.webContents.getURL();
    await win.webContents.executeJavaScript("window.location.href = 'https://example.com/'; true");
    await new Promise((r) => setTimeout(r, 500));
    return { before, after: win.webContents.getURL() };
  });
  expect(navigations.after).toBe(navigations.before);
  expect(navigations.after).toBe('app://cv-builder/index.html');
});
