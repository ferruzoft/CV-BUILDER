#!/usr/bin/env node
/**
 * Exports the CV through the real UI (same pipeline as the user) for each theme × format.
 * Usage:
 *   node export-cv.cjs <repoRoot> <outDir> [--themes a,b] [--formats pdf,html] [--locale en]
 *                      [--page A4|Letter] [--seed <path>]
 * Defaults: all three built-in themes, pdf, en, Letter, the fictitious fixture.
 * Files are named CV_<theme>_<locale>.<ext>. Requires a current build (`npm run build`).
 */
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const [root, outDir, ...rest] = process.argv.slice(2);
if (!root || !outDir) {
  console.error(
    'Usage: node export-cv.cjs <repoRoot> <outDir> [--themes a,b] [--formats pdf] [--locale en] [--page Letter] [--seed path]',
  );
  process.exit(1);
}
const opt = (name, fallback) => {
  const i = rest.indexOf(`--${name}`);
  return i >= 0 ? rest[i + 1] : fallback;
};
const themes = opt('themes', 'minimal-ats,navy-executive,teal-sidebar').split(',');
const formats = opt('formats', 'pdf').split(',');
const locale = opt('locale', 'en');
const page = opt('page', 'Letter');
const seed = path.resolve(root, opt('seed', 'fixtures/cv-fixture.json'));
const { _electron: electron } = require(path.join(root, 'node_modules', '@playwright', 'test'));

/** The main window, not the loading screen that opens before it (ADR 0037). */
async function mainWindow(app) {
  for (let i = 0; i < 600; i++) {
    const found = app.windows().find((p) => p.url().endsWith('/index.html'));
    if (found) return found;
    await new Promise((done) => setTimeout(done, 50));
  }
  throw new Error('The main window did not open in 30 s.');
}

(async () => {
  const out = path.resolve(outDir);
  fs.mkdirSync(out, { recursive: true });
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'cvb-export-'));
  const app = await electron.launch({
    args: [root],
    env: {
      ...process.env,
      CV_BUILDER_USER_DATA: userData,
      CV_BUILDER_E2E_IMPORT: seed,
      // The first-run setup and tour offer would cover the app (ADR 0019).
      CV_BUILDER_E2E_SKIP_INTRO: '1',
      CV_BUILDER_E2E_EXPORT_DIR: out,
    },
  });
  let failures = 0;
  try {
    const w = await mainWindow(app);
    await w.click('[data-testid="welcome-import-candidate"]');
    await w.click('[data-testid="nav-export"]');
    await w.selectOption('[data-testid="export-locale"]', locale);
    await w.selectOption('[data-testid="export-page-size"]', page);
    await w.fill('[data-testid="export-template"]', 'CV_{tema}_{idioma}.{ext}');
    for (const theme of themes) {
      await w.selectOption('[data-testid="export-theme"]', theme);
      for (const format of formats) {
        await w.check(`[data-testid="export-format-${format}"]`);
        const name = await w.textContent('[data-testid="export-filename"]');
        await w.click('[data-testid="export-run"]');
        await w.click('[data-testid="confirm-ok"]'); // it asks first (ADR 0036)
        // This file's result (or an error), not the one of the export before.
        await w
          .locator('[data-testid="export-result"][data-status="error"]')
          .or(w.locator('[data-testid="export-result"]', { has: w.locator('code', { hasText: name }) }))
          .waitFor({ timeout: 30000 });
        const status = await w.getAttribute('[data-testid="export-result"]', 'data-status');
        const verified = await w.getAttribute('[data-testid="export-result"]', 'data-verified');
        if (status !== 'saved' || verified !== 'true') failures++;
        console.log(`${theme} ${format}: ${name} status=${status} verified=${verified}`);
      }
    }
  } finally {
    await app.close();
    fs.rmSync(userData, { recursive: true, force: true });
  }
  console.log(`Output: ${out}`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
