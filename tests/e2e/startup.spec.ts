import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron as electron, expect, test } from '@playwright/test';
import electronBinary from 'electron';
import { FIXTURE_PATH, launchApp, mainPage, ROOT } from './helpers/launch';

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
    // Not through Playwright: the app quits by itself at once, sometimes before Playwright has finished connecting.
    const app =
      executablePath !== undefined && executablePath !== ''
        ? spawn(executablePath, { env })
        : spawn(electronBinary as unknown as string, [ROOT], { env }); // in Node, the module is the path
    expect(await once(app, 'exit')).toEqual([0, null]);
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

test('the first start of another version says once that the CVs are still there', async () => {
  const userDataDir = mkdtempSync(join(tmpdir(), 'cv-builder-update-'));
  const version = (JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version: string })
    .version;
  writeFileSync(join(userDataDir, 'preferences.json'), JSON.stringify({ language: 'es' }));
  mkdirSync(join(userDataDir, 'data'));
  // Data an earlier version left: a CV in its format, and the record of who opened it.
  copyFileSync(FIXTURE_PATH, join(userDataDir, 'data', 'cv.json'));
  writeFileSync(join(userDataDir, 'versions.json'), JSON.stringify({ last: '0.1.0', seen: ['0.1.0'] }));
  const portable = process.env.PORTABLE_EXECUTABLE_FILE;
  process.env.PORTABLE_EXECUTABLE_FILE = 'C:/somewhere/CV-Builder-portable.exe';
  try {
    const first = await launchApp({ userDataDir, seed: null });
    try {
      const notice = first.window.getByTestId('action-notice-text');
      await expect(notice).toContainText(`de la versión 0.1.0 a la ${version}`);
      await expect(notice).toContainText('La versión portable y la instalada usan los mismos datos.');
      expect(first.readProject().profile.name).toBe('Ana Lucía Ejemplo Núñez');
      await first.window.getByTestId('action-notice-close').click();
      await expect(notice).toHaveCount(0);
    } finally {
      await first.close();
    }
    const second = await launchApp({ userDataDir, seed: null });
    try {
      await expect(second.window.getByTestId('nav-editor')).toBeVisible();
      // Main had nothing to say: not just "not yet shown".
      const answer = await second.window.evaluate(() => window.cvApi.takeVersionChange());
      expect(answer.change).toBeNull();
      await expect(second.window.getByTestId('action-notice')).toHaveCount(0);
    } finally {
      await second.close();
    }
  } finally {
    if (portable === undefined) delete process.env.PORTABLE_EXECUTABLE_FILE;
    else process.env.PORTABLE_EXECUTABLE_FILE = portable;
    rmSync(userDataDir, { recursive: true, force: true });
  }
});

test('after a CV that cannot be opened, starting another one does not say that everything is as it was', async () => {
  const userDataDir = mkdtempSync(join(tmpdir(), 'cv-builder-update-'));
  mkdirSync(join(userDataDir, 'data'));
  writeFileSync(join(userDataDir, 'data', 'cv.json'), 'not a CV');
  writeFileSync(join(userDataDir, 'versions.json'), JSON.stringify({ last: '0.1.0', seen: ['0.1.0'] }));
  const ctx = await launchApp({ userDataDir, seed: null });
  try {
    const { window } = ctx;
    await window.getByTestId('welcome-empty').click();
    await expect(window.getByTestId('nav-editor')).toBeVisible();
    await window.waitForTimeout(500);
    await expect(window.getByTestId('action-notice')).toHaveCount(0);
  } finally {
    await ctx.dispose();
  }
});
