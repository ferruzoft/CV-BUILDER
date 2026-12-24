import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { _electron as electron, expect, type ElectronApplication, type Page } from '@playwright/test';

export const ROOT = resolve(__dirname, '../../..');
export const FIXTURE_PATH = join(ROOT, 'fixtures', 'cv-fixture.json');
export const JSON_RESUME_FIXTURE_PATH = join(ROOT, 'fixtures', 'json-resume-fixture.json');

export interface LaunchOptions {
  /** Reuse a userData folder (to test persistence across restarts). Default: a new temp folder. */
  userDataDir?: string;
  /** File offered for import on first launch (CV_BUILDER_E2E_IMPORT). Default: the fictitious fixture. `null` = none. */
  seed?: string | null;
  /** Exports are written here without a save dialog (CV_BUILDER_E2E_EXPORT_DIR). */
  exportDir?: string;
  /** File the app opens instead of showing an open dialog (CV_BUILDER_E2E_OPEN_FILE). */
  openFile?: string;
  /** Fixed device scale factor (CV_BUILDER_E2E_SCALE), for pixel comparisons. */
  scale?: number;
  /**
   * Let the app's own light/dark choice reach the page. By default Playwright emulates
   * `prefers-color-scheme: light`, which hides the appearance setting (ADR 0018).
   */
  realColorScheme?: boolean;
  /**
   * Show the first-run setup and the tour offer as a new user would. Default: skipped
   * (CV_BUILDER_E2E_SKIP_INTRO=1), since every test starts with a fresh profile (ADR 0019).
   */
  intro?: boolean;
}

export interface CvJson {
  schemaVersion: number;
  locales: { available: string[]; default: string };
  profile: { name: string; headline: Record<string, string> };
  sections: { id: string; items: { id: string; values: Record<string, unknown> }[] }[];
  variants: {
    id: string;
    name: string;
    locale: string;
    sections?: Record<string, { visible?: boolean; items?: Record<string, boolean> }>;
    metadata?: Record<string, unknown>;
  }[];
}

export interface LaunchedApp {
  app: ElectronApplication;
  window: Page;
  userDataDir: string;
  /** Closes the app (pending changes are flushed by the app itself). */
  close(): Promise<void>;
  /** Closes the app and deletes its temp userData folder. */
  dispose(): Promise<void>;
  /** Reads the persisted project file. */
  readProject(): CvJson;
}

/** The main window, once the loading screen that opens before it (ADR 0037) is gone. */
export async function mainPage(app: ElectronApplication): Promise<Page> {
  let main: Page | undefined;
  await expect
    .poll(
      () => {
        const pages = app.windows();
        main = pages.find((w) => w.url().endsWith('/index.html'));
        return main !== undefined && pages.length === 1;
      },
      { timeout: 30_000, intervals: [50] },
    )
    .toBe(true);
  if (!main) throw new Error('the main window did not open');
  return main;
}

/**
 * Opens the built app, or the packaged one when CV_BUILDER_E2E_EXECUTABLE is set. Always with Chromium's sandbox, as
 * people run it: on Linux, Playwright turns it off unless told otherwise.
 */
export function openApp(
  env: Record<string, string>,
  options: { colorScheme?: null } = {},
): Promise<ElectronApplication> {
  const executablePath = process.env.CV_BUILDER_E2E_EXECUTABLE;
  const what = executablePath !== undefined && executablePath !== '' ? { executablePath } : { args: [ROOT] };
  return electron.launch({ ...what, env, chromiumSandbox: true, ...options });
}

/**
 * Launches the app with an isolated userData folder so tests never touch real data.
 * Uses the packaged executable when CV_BUILDER_E2E_EXECUTABLE is set.
 */
export async function launchApp(options: LaunchOptions = {}): Promise<LaunchedApp> {
  const userDataDir = options.userDataDir ?? mkdtempSync(join(tmpdir(), 'cv-builder-e2e-'));
  const env = { ...process.env, CV_BUILDER_USER_DATA: userDataDir } as Record<string, string>;
  delete env.ELECTRON_RENDERER_URL; // load the built renderer, never a dev server
  delete env.CV_BUILDER_E2E_IMPORT;
  const seed = options.seed === undefined ? FIXTURE_PATH : options.seed;
  if (seed !== null) env.CV_BUILDER_E2E_IMPORT = seed;
  delete env.CV_BUILDER_E2E_EXPORT_DIR;
  if (options.exportDir !== undefined) env.CV_BUILDER_E2E_EXPORT_DIR = options.exportDir;
  delete env.CV_BUILDER_E2E_OPEN_FILE;
  if (options.openFile !== undefined) env.CV_BUILDER_E2E_OPEN_FILE = options.openFile;
  if (options.intro === true) delete env.CV_BUILDER_E2E_SKIP_INTRO;
  else env.CV_BUILDER_E2E_SKIP_INTRO = '1';
  delete env.CV_BUILDER_E2E_SCALE;
  if (options.scale !== undefined) env.CV_BUILDER_E2E_SCALE = String(options.scale);

  const app = await openApp(env, options.realColorScheme === true ? { colorScheme: null } : {});

  const window = await mainPage(app);
  await window.waitForLoadState('domcontentloaded');

  let closed = false;
  const close = async (): Promise<void> => {
    if (closed) return;
    closed = true;
    await app.close();
  };
  return {
    app,
    window,
    userDataDir,
    close,
    async dispose() {
      await close();
      rmSync(userDataDir, { recursive: true, force: true });
    },
    readProject() {
      return JSON.parse(readFileSync(join(userDataDir, 'data', 'cv.json'), 'utf8')) as CvJson;
    },
  };
}

/** Launches and imports the fixture through the welcome screen, ending in the editor. */
export async function launchWithFixtureProject(options: LaunchOptions = {}): Promise<LaunchedApp> {
  const ctx = await launchApp(options);
  await ctx.window.getByTestId('welcome-import-candidate').click();
  await expect(ctx.window.getByTestId('nav-editor')).toBeVisible();
  return ctx;
}

/** Waits until the autosave indicator reports "saved". */
export async function waitForSaved(window: Page): Promise<void> {
  await expect(window.getByTestId('save-status')).toHaveAttribute('data-status', 'saved');
}

/** Answers the window's confirmation dialog (ADR 0036) with its action button, and waits for it to close. */
export async function confirmDialog(window: Page): Promise<void> {
  const dialog = window.getByTestId('confirm-dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByTestId('confirm-ok').click();
  await expect(dialog).toBeHidden();
}

/** Answers the window's confirmation dialog with Cancel. */
export async function cancelDialog(window: Page): Promise<void> {
  const dialog = window.getByTestId('confirm-dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByTestId('confirm-cancel').click();
  await expect(dialog).toBeHidden();
}

/** Export → single file: unfolds step 3, the file properties (folded when nothing needs attention). */
export async function openMetadata(window: Page): Promise<void> {
  const toggle = window.getByTestId('meta-toggle');
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
}

/**
 * Records the addresses the app hands to the computer's browser instead of opening them; call it before the action
 * and read them with the function it returns.
 */
export async function recordExternalLinks(app: ElectronApplication): Promise<() => Promise<string[]>> {
  await app.evaluate(({ shell }) => {
    const store = globalThis as unknown as { openedLinks: string[] };
    store.openedLinks = [];
    shell.openExternal = (url) => {
      store.openedLinks.push(url);
      return Promise.resolve();
    };
  });
  return () => app.evaluate(() => (globalThis as unknown as { openedLinks: string[] }).openedLinks);
}
