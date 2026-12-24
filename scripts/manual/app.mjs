/**
 * Starts the built app for the manual's pictures and videos (ADR 0027): a temporary profile in the given
 * interface language, light appearance, a fixed window size and scale, and — when a project is wanted — the
 * fictitious fixture imported through the real "Import JSON file…" button. Never any other project: the
 * pictures are versioned, and the privacy check cannot read pictures.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '../..');
export const FIXTURE = join(ROOT, 'fixtures', 'cv-fixture.json');
export const LANGUAGES = ['en', 'es', 'pt'];
export const SIZE = { width: 1280, height: 800 };

const require = createRequire(import.meta.url);
const { _electron: electron } = require(join(ROOT, 'node_modules', '@playwright', 'test'));

/** `testid:foo` or a CSS selector → a Playwright locator. */
export function locate(page, target) {
  return target.startsWith('testid:') ? page.getByTestId(target.slice(7)) : page.locator(target);
}

/** `mistakes`, when given, turns the fixture's text into the damaged file that the open dialog returns instead. */
export async function launch(lang, { project = true, video = null, mistakes = null } = {}) {
  const userData = mkdtempSync(join(tmpdir(), 'cvb-manual-'));
  const exportDir = mkdtempSync(join(tmpdir(), 'cvb-manual-out-'));
  writeFileSync(
    join(userData, 'preferences.json'),
    // Milestones of the readiness score already seen: no note in the pictures (ADR 0029).
    JSON.stringify({ language: lang, appearance: 'light', tutorialDone: true, readinessMilestone: 100 }),
  );
  let openFile = FIXTURE;
  if (mistakes) {
    openFile = join(exportDir, 'cv.json');
    writeFileSync(openFile, mistakes(readFileSync(FIXTURE, 'utf8')));
  }
  const env = {
    ...process.env,
    CV_BUILDER_USER_DATA: userData,
    CV_BUILDER_E2E_SKIP_INTRO: '1',
    CV_BUILDER_E2E_SCALE: '1',
    CV_BUILDER_E2E_OPEN_FILE: openFile,
    CV_BUILDER_E2E_EXPORT_DIR: exportDir,
  };
  delete env.ELECTRON_RENDERER_URL;
  delete env.CV_BUILDER_E2E_IMPORT;
  const app = await electron.launch({
    args: [ROOT],
    env,
    ...(video ? { recordVideo: { dir: video, size: SIZE } } : {}),
  });
  // Not the loading screen that opens before the main window (ADR 0037).
  const isMain = (w) => w.url().endsWith('/index.html');
  let page = app.windows().find(isMain);
  for (let tries = 0; !page; tries++) {
    if (tries > 600) throw new Error('The main window did not open in 30 s.');
    await new Promise((done) => setTimeout(done, 50));
    page = app.windows().find(isMain);
  }
  await page.waitForLoadState('domcontentloaded');
  await page.locator('[data-testid="welcome"], [data-testid="nav-editor"]').first().waitFor();
  // The window opens maximized once shown: give it the fixed size afterwards.
  await app.evaluate(({ BrowserWindow }, size) => {
    const win = BrowserWindow.getAllWindows().find((w) => !w.webContents.getURL().includes('#'));
    win?.unmaximize();
    win?.setContentSize(size.width, size.height);
  }, SIZE);
  await page.waitForFunction((w) => window.innerWidth === w, SIZE.width);
  if (project) {
    await page.getByTestId('welcome-import-file').click();
    await page.getByTestId('nav-editor').waitFor();
    // The CV in the reader's language everywhere — the editor's content language and the variant's language
    // (previews, comparisons, offer matching and export use the variant's) — and no "imported" notice.
    await page.getByTestId('nav-variants').click();
    await page.getByTestId('variant-tab-settings').click();
    await page.getByTestId('variant-locale').selectOption(lang);
    await page.getByTestId('nav-editor').click();
    await page.getByTestId(`locale-${lang}`).click();
    const notice = page.locator('[data-testid="notice"] button');
    if (await notice.count()) await notice.first().click();
  }
  return {
    app,
    page,
    /** Where exports are written without a save dialog (CV_BUILDER_E2E_EXPORT_DIR). */
    exportDir,
    async dispose() {
      await app.close();
      rmSync(userData, { recursive: true, force: true });
      rmSync(exportDir, { recursive: true, force: true });
    },
  };
}

/** Waits until every visible preview finished printing and drawing. */
export async function settle(page) {
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('[data-status]')]
        .filter((el) => el.closest('.preview') && el.getClientRects().length > 0)
        .every((el) => el.getAttribute('data-status') !== 'rendering'),
    undefined,
    { timeout: 30_000 },
  );
  await page.waitForTimeout(700);
}
