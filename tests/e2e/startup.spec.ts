import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron as electron, expect, test } from '@playwright/test';
import { ROOT } from './helpers/launch';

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
      const window = await app.firstWindow();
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
