/**
 * Runs in its own app instance: a blocked navigation leaves Playwright waiting
 * for a navigation that never completes, which would disturb other tests.
 */
import { createSocket } from 'node:dgram';
import { createServer, type AddressInfo } from 'node:net';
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

test('nothing reaches the network by WebRTC, connection hints, name lookups or dictionary downloads', async () => {
  // These do not go through the session's request filter (SA-20261223-22, -23). The listeners are on this computer.
  const received = { udp: 0, tcp: 0 };
  const udp = createSocket('udp4').on('message', () => received.udp++);
  await new Promise<void>((resolve) => udp.bind(0, '127.0.0.1', resolve));
  const tcp = createServer((socket) => {
    received.tcp++;
    socket.on('error', () => undefined).destroy();
  });
  await new Promise<void>((resolve) => tcp.listen(0, '127.0.0.1', resolve));
  try {
    const ports = { udp: udp.address().port, tcp: (tcp.address() as AddressInfo).port };
    // Albanian: a language Windows has no dictionary for, so Chromium tries to download one.
    await ctx.app.evaluate(({ session }, port) => {
      session.defaultSession.setSpellCheckerDictionaryDownloadURL(`http://127.0.0.1:${port}/`);
      session.defaultSession.setSpellCheckerLanguages(['sq']);
    }, ports.tcp);
    await ctx.window.evaluate(async ({ udp, tcp }) => {
      const hint = document.createElement('link');
      hint.rel = 'preconnect';
      hint.href = `http://127.0.0.1:${tcp}/`;
      document.head.append(hint);
      const connection = new RTCPeerConnection({
        iceServers: [
          { urls: `stun:127.0.0.1:${udp}` },
          { urls: `turn:127.0.0.1:${tcp}?transport=tcp`, username: 'data', credential: 'x' },
        ],
      });
      connection.createDataChannel('data');
      await connection.setLocalDescription(await connection.createOffer());
      await new Promise((resolve) => setTimeout(resolve, 1500));
      connection.close();
      hint.remove();
    }, ports);
    expect(received).toEqual({ udp: 0, tcp: 0 });
  } finally {
    udp.close();
    tcp.close();
  }
  const localhost = await ctx.app.evaluate(({ session }) =>
    session.defaultSession.resolveHost('localhost').then(
      () => 'resolved',
      () => 'refused',
    ),
  );
  expect(localhost).toBe('refused');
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
