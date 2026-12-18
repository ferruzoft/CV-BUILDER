import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { _electron as electron, type ElectronApplication, type Page } from '@playwright/test';

export interface LaunchedApp {
  app: ElectronApplication;
  window: Page;
  userDataDir: string;
  close(): Promise<void>;
}

/**
 * Launches the app with an isolated, throw-away userData folder so tests never
 * touch real data. Uses the packaged executable when CV_BUILDER_E2E_EXECUTABLE is set.
 */
export async function launchApp(): Promise<LaunchedApp> {
  const userDataDir = mkdtempSync(join(tmpdir(), 'cv-builder-e2e-'));
  const executablePath = process.env.CV_BUILDER_E2E_EXECUTABLE;
  const env = { ...process.env, CV_BUILDER_USER_DATA: userDataDir } as Record<string, string>;
  // The renderer must load the built files, not a dev server.
  delete env.ELECTRON_RENDERER_URL;

  const app =
    executablePath !== undefined && executablePath !== ''
      ? await electron.launch({ executablePath, env })
      : await electron.launch({ args: [resolve(__dirname, '../../..')], env });

  const window = await app.firstWindow();
  await window.waitForLoadState('domcontentloaded');

  return {
    app,
    window,
    userDataDir,
    async close() {
      await app.close();
      rmSync(userDataDir, { recursive: true, force: true });
    },
  };
}
