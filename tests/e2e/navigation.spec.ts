/**
 * Runs in its own app instance: a blocked navigation leaves Playwright waiting
 * for a navigation that never completes, which would disturb other tests.
 */
import { expect, test } from '@playwright/test';
import { launchWithFixtureProject, type LaunchedApp } from './helpers/launch';

let ctx: LaunchedApp;

test.beforeAll(async () => {
  ctx = await launchWithFixtureProject();
});

test.afterAll(async () => {
  await ctx.dispose();
});

test('window.open is denied and opens no new window', async () => {
  // The hidden print window may exist; what matters is that window.open adds nothing.
  const before = ctx.app.windows().length;
  const blocked = await ctx.window.evaluate(() => window.open('https://example.com') === null);
  expect(blocked).toBe(true);
  expect(ctx.app.windows()).toHaveLength(before);
});

test('navigation to a foreign origin is blocked', async () => {
  const navigations = await ctx.app.evaluate(async ({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows().find((w) => w.isVisible());
    if (!win) throw new Error('no window');
    const before = win.webContents.getURL();
    await win.webContents.executeJavaScript("window.location.href = 'https://example.com/'; true");
    await new Promise((r) => setTimeout(r, 500));
    return { before, after: win.webContents.getURL() };
  });
  expect(navigations.after).toBe(navigations.before);
  expect(navigations.after).toBe('app://cv-builder/index.html');
});
