import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron as electron, expect, test } from '@playwright/test';
import { mainPage, ROOT } from './helpers/launch';

/** The startup check (ADR 0028): a computer where the app cannot save stops it with a message, in its language. */

test('a data folder that cannot be written stops the start with a message in the chosen language', async () => {
  const userData = mkdtempSync(join(tmpdir(), 'cv-builder-startup-'));
  const log = join(userData, 'dialogs.jsonl');
  // A file where the data folder should be: nothing can be saved there.
  writeFileSync(join(userData, 'data'), 'not a folder');
  writeFileSync(join(userData, 'preferences.json'), JSON.stringify({ language: 'pt' }));
  try {
    const env = { ...process.env, CV_BUILDER_USER_DATA: userData, CV_BUILDER_E2E_DIALOG_LOG: log } as Record<
      string,
      string
    >;
    delete env.ELECTRON_RENDERER_URL;
    const executablePath = process.env.CV_BUILDER_E2E_EXECUTABLE;
    const app =
      executablePath !== undefined && executablePath !== ''
        ? await electron.launch({ executablePath, env })
        : await electron.launch({ args: [ROOT], env });
    const closed = app.waitForEvent('close');
    await closed; // it quits by itself: no window was opened
    const lines = readFileSync(log, 'utf8')
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l) as Record<string, unknown>);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ id: 'dataFolder', fatal: true, language: 'pt' });
    expect(String(lines[0]?.title)).toContain('não consegue salvar');
  } finally {
    rmSync(userData, { recursive: true, force: true });
  }
});

test('a warning (little free space) is shown, and the app still opens after "Continue"', async () => {
  const userData = mkdtempSync(join(tmpdir(), 'cv-builder-startup-'));
  const log = join(userData, 'dialogs.jsonl');
  try {
    const env = {
      ...process.env,
      CV_BUILDER_USER_DATA: userData,
      CV_BUILDER_E2E_DIALOG_LOG: log,
      // More free space than any disk has: the warning always fires.
      CV_BUILDER_E2E_MIN_FREE_BYTES: String(Number.MAX_SAFE_INTEGER),
      CV_BUILDER_E2E_SKIP_INTRO: '1',
    } as Record<string, string>;
    delete env.ELECTRON_RENDERER_URL;
    const executablePath = process.env.CV_BUILDER_E2E_EXECUTABLE;
    const app =
      executablePath !== undefined && executablePath !== ''
        ? await electron.launch({ executablePath, env })
        : await electron.launch({ args: [ROOT], env });
    try {
      const window = await mainPage(app);
      await expect(window.getByTestId('welcome')).toBeVisible();
      const lines = readFileSync(log, 'utf8')
        .trim()
        .split('\n')
        .map((l) => JSON.parse(l) as Record<string, unknown>);
      expect(lines).toHaveLength(1);
      expect(lines[0]).toMatchObject({ id: 'diskSpace', fatal: false });
    } finally {
      await app.close();
    }
  } finally {
    rmSync(userData, { recursive: true, force: true });
  }
});

test('a slow start shows a loading screen in the interface language, gone when the main window shows', async () => {
  const userData = mkdtempSync(join(tmpdir(), 'cv-builder-splash-'));
  writeFileSync(join(userData, 'preferences.json'), JSON.stringify({ language: 'pt', appearance: 'dark' }));
  const env = {
    ...process.env,
    CV_BUILDER_USER_DATA: userData,
    CV_BUILDER_E2E_SLOW_START_MS: '2500',
  } as Record<string, string>;
  delete env.ELECTRON_RENDERER_URL;
  const executablePath = process.env.CV_BUILDER_E2E_EXECUTABLE;
  const app =
    executablePath !== undefined && executablePath !== ''
      ? await electron.launch({ executablePath, env })
      : await electron.launch({ args: [ROOT], env });
  try {
    const splash = await app.firstWindow();
    await splash.locator('#splash-text').waitFor({ state: 'attached' });
    const seen = await splash.evaluate(() => ({
      url: location.href,
      lang: document.documentElement.lang,
      text: document.querySelector('#splash-text')?.textContent,
      bridge: 'cvApi' in window,
    }));
    expect(seen).toMatchObject({ lang: 'pt', text: 'Abrindo o CV Builder…', bridge: false });
    expect(seen.url).toContain('/__render/');

    const visible = () =>
      app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()
          .filter((w) => w.isVisible())
          .map((w) => w.webContents.getURL().replace(/\/[a-f0-9]{32}/, '')),
      );
    await expect.poll(visible).toEqual(['app://cv-builder/__render.html']);

    await mainPage(app); // and only it
    const windows = await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows().map((w) => ({ visible: w.isVisible(), maximized: w.isMaximized() })),
    );
    expect(windows).toEqual([{ visible: true, maximized: true }]);
  } finally {
    await app.close();
    rmSync(userData, { recursive: true, force: true });
  }
});
