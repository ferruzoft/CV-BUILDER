#!/usr/bin/env node
/**
 * Screenshots of the main screens with the fictitious fixture.
 * Usage: node app-shots.cjs <repoRoot> <outDir> [--theme <id>] [--seed <path>]
 * Requires a current build (`npm run build`).
 */
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const [root, outDir, ...rest] = process.argv.slice(2);
if (!root || !outDir) {
  console.error('Usage: node app-shots.cjs <repoRoot> <outDir> [--theme <id>] [--seed <path>]');
  process.exit(1);
}
const opt = (name, fallback) => {
  const i = rest.indexOf(`--${name}`);
  return i >= 0 ? rest[i + 1] : fallback;
};
const seed = path.resolve(root, opt('seed', 'fixtures/cv-fixture.json'));
const theme = opt('theme', undefined);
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
  fs.mkdirSync(outDir, { recursive: true });
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'cvb-shots-'));
  const app = await electron.launch({
    args: [root],
    env: {
      ...process.env,
      CV_BUILDER_USER_DATA: userData,
      CV_BUILDER_E2E_IMPORT: seed,
      // The first-run setup and tour offer would cover the app (ADR 0019).
      CV_BUILDER_E2E_SKIP_INTRO: '1',
    },
  });
  try {
    const w = await mainWindow(app);
    await w.setViewportSize({ width: 1440, height: 900 });
    const ready = () =>
      w.waitForSelector('[data-testid="preview-status"][data-status="ready"]', { timeout: 30000 });
    await w.waitForSelector('[data-testid="welcome"]');
    await w.screenshot({ path: path.join(outDir, '1-welcome.png') });
    await w.click('[data-testid="welcome-import-candidate"]');
    if (theme) {
      await w.click('[data-testid="nav-themes"]');
      await w.check(`[data-testid="theme-${theme}"]`);
    }
    await w.click('[data-testid="nav-editor"]');
    await ready();
    await w.screenshot({ path: path.join(outDir, '2-editor.png') });
    await w.click('[data-testid="nav-export"]');
    await ready();
    await w.screenshot({ path: path.join(outDir, '3-export.png') });
    await w.click('[data-testid="nav-themes"]');
    await ready();
    await w.screenshot({ path: path.join(outDir, '4-themes.png') });
    await w.click('[data-testid="nav-variants"]');
    await ready();
    await w.screenshot({ path: path.join(outDir, '5-variants.png') });
    await w.click('[data-testid="variant-tab-content"]');
    await w.screenshot({ path: path.join(outDir, '6-variants-content.png') });
    await w.click('[data-testid="nav-export"]');
    await w.click('[data-testid="export-tab-ats"]');
    await w.waitForTimeout(1500);
    await w.screenshot({ path: path.join(outDir, '7-export-ats.png') });
    await w.click('[data-testid="export-tab-parser"]');
    await w.waitForTimeout(500);
    await w.screenshot({ path: path.join(outDir, '8-export-parser.png') });
    console.log(`Screenshots written to ${outDir}`);
  } finally {
    await app.close();
    fs.rmSync(userData, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
