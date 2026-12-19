import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PNG } from 'pngjs';
import { expect, test } from '@playwright/test';
import { launchWithFixtureProject, ROOT, type LaunchedApp } from './helpers/launch';

/**
 * Visual regression of the three built-in themes: the PDF pages the app prints (same pipeline as the
 * export) are compared pixel by pixel with stored snapshots, with a small tolerance.
 *
 * Snapshots are per operating system (font rasterization differs): tests/visual/<platform>/. They are
 * created and compared on Windows. On macOS/Linux the test is skipped unless CV_BUILDER_VISUAL=1, which
 * creates and compares that system's own folder. CV_BUILDER_UPDATE_SNAPSHOTS=1 rewrites them after an
 * intended change (look at the new images before committing them).
 */
const THEMES = ['minimal-ats', 'navy-executive', 'teal-sidebar'] as const;
const SNAPSHOTS = join(ROOT, 'tests', 'visual', process.platform);
/** Share of pixels that may differ (anti-aliasing noise), and per-pixel color threshold. */
const MAX_DIFF_RATIO = 0.003;
const PIXEL_THRESHOLD = 0.1;

const enabled = process.platform === 'win32' || process.env.CV_BUILDER_VISUAL === '1';
const update = process.env.CV_BUILDER_UPDATE_SNAPSHOTS === '1';
/** First opt-in run on this system: its snapshot folder does not exist yet, so it is created. */
const firstRun = !existsSync(SNAPSHOTS);

let ctx: LaunchedApp;

type Pixelmatch = (
  a: Uint8Array,
  b: Uint8Array,
  diff: Uint8Array,
  width: number,
  height: number,
  options?: { threshold?: number },
) => number;

/** pixelmatch is ESM-only and these tests compile to CommonJS: load it by URL (as pdf.js elsewhere). */
async function loadPixelmatch(): Promise<Pixelmatch> {
  const mod = (await import(pathToFileURL(join(ROOT, 'node_modules/pixelmatch/index.js')).href)) as {
    default: Pixelmatch;
  };
  return mod.default;
}

test.describe.configure({ mode: 'serial' });
test.skip(!enabled, 'Visual snapshots are kept for Windows; set CV_BUILDER_VISUAL=1 to use them elsewhere.');

test.beforeAll(async () => {
  ctx = await launchWithFixtureProject({ scale: 1 });
  // A fixed window size gives the preview a fixed width, hence fixed page images.
  await ctx.app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows().find((w) => w.isVisible());
    win?.unmaximize();
    win?.setContentSize(1440, 900);
  });
  await ctx.window.getByTestId('nav-export').click();
  await ctx.window.getByTestId('export-locale').selectOption('en');
  await ctx.window.getByTestId('export-page-size').selectOption('Letter');
  // 200 %: about 800 px per page, enough detail to catch a moved line.
  await ctx.window.getByTestId('preview-zoom-reset').click();
  for (let i = 0; i < 4; i++) await ctx.window.getByTestId('preview-zoom-in').click();
  await expect(ctx.window.getByTestId('preview-pages')).toHaveAttribute('data-zoom', '2');
});

test.afterAll(async () => {
  await ctx.dispose();
});

/** Every page of the current preview as PNG bytes, once drawing has settled. */
async function pagesAsPng(theme: string): Promise<Buffer[]> {
  const pages = ctx.window.getByTestId('preview-pages');
  // The pages of THIS theme at 200 % (the previous theme stays on screen until the new PDF is drawn).
  await expect(pages).toHaveAttribute('data-rendered', `${theme}|Letter|en|2`, { timeout: 30_000 });
  await expect(ctx.window.getByTestId('preview-status')).toHaveAttribute('data-status', 'ready', {
    timeout: 30_000,
  });
  // Drawing at 200 % happens after the PDF arrives: wait until two reads in a row agree.
  let previous = '';
  for (let attempt = 0; attempt < 20; attempt++) {
    const urls = await pages.evaluate((el) =>
      [...el.querySelectorAll('canvas')].map((c) => c.toDataURL('image/png')),
    );
    const joined = urls.join('|');
    if (urls.length > 0 && joined === previous) {
      return urls.map((u) => Buffer.from(u.slice(u.indexOf(',') + 1), 'base64'));
    }
    previous = joined;
    await ctx.window.waitForTimeout(400);
  }
  throw new Error('The preview did not settle.');
}

for (const theme of THEMES) {
  test(`theme ${theme} looks as approved`, async () => {
    const testInfo = test.info();
    const pixelmatch = await loadPixelmatch();
    await ctx.window.getByTestId('export-theme').selectOption(theme);
    const pages = await pagesAsPng(theme);
    mkdirSync(SNAPSHOTS, { recursive: true });
    for (const [index, bytes] of pages.entries()) {
      const name = `${theme}-p${String(index + 1)}.png`;
      const file = join(SNAPSHOTS, name);
      if (update || firstRun) {
        writeFileSync(file, bytes);
        testInfo.annotations.push({ type: 'snapshot', description: `wrote ${name}` });
        continue;
      }
      // A page without a snapshot is a page the theme added (or a deleted snapshot): a difference too.
      if (!existsSync(file)) {
        writeFileSync(testInfo.outputPath(`${name}-actual.png`), bytes);
        throw new Error(`${name}: no snapshot for this page (CV_BUILDER_UPDATE_SNAPSHOTS=1 to accept it)`);
      }
      const expected = PNG.sync.read(readFileSync(file));
      const actual = PNG.sync.read(bytes);
      expect([actual.width, actual.height], `${name}: page size`).toEqual([expected.width, expected.height]);
      const diff = new PNG({ width: expected.width, height: expected.height });
      const changed = pixelmatch(expected.data, actual.data, diff.data, expected.width, expected.height, {
        threshold: PIXEL_THRESHOLD,
      });
      const ratio = changed / (expected.width * expected.height);
      if (ratio > MAX_DIFF_RATIO) {
        writeFileSync(testInfo.outputPath(`${name}-actual.png`), bytes);
        writeFileSync(testInfo.outputPath(`${name}-diff.png`), PNG.sync.write(diff));
      }
      expect(ratio, `${name}: ${String(changed)} pixels differ (see test-results)`).toBeLessThanOrEqual(
        MAX_DIFF_RATIO,
      );
    }
    // The snapshots fix the page count both ways: a page that disappeared is a difference too.
    const extra = join(SNAPSHOTS, `${theme}-p${String(pages.length + 1)}.png`);
    expect(update || firstRun || !existsSync(extra), `${theme}: fewer pages than the snapshots`).toBe(true);
  });
}
