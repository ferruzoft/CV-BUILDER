import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { launchApp, launchWithFixtureProject, type LaunchedApp } from './helpers/launch';

/**
 * The layout adapts to the window (backlog item 28, ADR 0031): on every screen, from the smallest window the app
 * allows (1024×640) up, no control overlaps another, nothing scrolls sideways and the page is never wider than the
 * window. English at three sizes; Spanish and Portuguese, whose labels are longer, at the smallest — also with the
 * widest letters a Linux desktop gives the interface.
 */

test.describe.configure({ mode: 'serial' });

let ctx: LaunchedApp;
let dir = '';

test.beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'cvb-layout-'));
  writeFileSync(join(dir, 'preferences.json'), JSON.stringify({ language: 'en', tutorialDone: true }));
  ctx = await launchWithFixtureProject({ userDataDir: dir });
});
test.afterAll(async () => {
  await ctx.dispose();
});

/** Resizes the main window's content; returns the size the page really got. */
async function resize(width: number, height: number): Promise<[number, number]> {
  await ctx.app.evaluate(
    async ({ BrowserWindow }, size) => {
      // The main window: not the preview or manual window (#…), nor the hidden one that prints PDFs (/__render/).
      const win = BrowserWindow.getAllWindows().find((w) => {
        const url = w.webContents.getURL();
        return !url.includes('#') && !url.includes('/__render/');
      });
      if (!win) return;
      // The app opens maximized. Unmaximizing a window that is not maximized restores its earlier size and
      // undoes the resize, so only a maximized one is unmaximized (and waited for).
      if (win.isMaximized()) {
        await new Promise<void>((resolve) => {
          win.once('unmaximize', () => {
            resolve();
          });
          win.unmaximize();
        });
      }
      win.setContentSize(size.width, size.height);
    },
    { width, height },
  );
  await ctx.window.waitForTimeout(500);
  return ctx.window.evaluate(() => [window.innerWidth, window.innerHeight] as [number, number]);
}

/**
 * What is wrong with the screen shown: a page wider than the window, a panel that scrolls sideways, a control cut
 * off by a box that hides its overflow, or a control whose visible part overlaps another control, a label, a badge
 * or a heading. A visible part is the box cut by every scrolling ancestor, so things scrolled out of a panel do not
 * count; neither do those in a folded <details> or in a pinned (sticky) bar, which content scrolls under on purpose
 * (that bar holds a single button today: a second one there would not be checked).
 */
function problems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const issues: string[] = [];
    const root = document.documentElement;
    if (root.scrollWidth > window.innerWidth + 1) issues.push(`page ${String(root.scrollWidth)} px wide`);

    const shownBox = (el: Element) => {
      const r = el.getBoundingClientRect();
      let box = { l: r.left, t: r.top, r: r.right, b: r.bottom };
      for (let p = el.parentElement; p && p !== root; p = p.parentElement) {
        const cs = getComputedStyle(p);
        if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') {
          const q = p.getBoundingClientRect();
          box = {
            l: Math.max(box.l, q.left),
            t: Math.max(box.t, q.top),
            r: Math.min(box.r, q.right),
            b: Math.min(box.b, q.bottom),
          };
        }
      }
      box = {
        l: Math.max(box.l, 0),
        t: Math.max(box.t, 0),
        r: Math.min(box.r, window.innerWidth),
        b: Math.min(box.b, window.innerHeight),
      };
      return box.r - box.l > 1 && box.b - box.t > 1 ? box : null;
    };
    const counts = (el: Element) => {
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none') return false;
      if (el.closest('[hidden], dialog:not([open]), .preview__pages, .visually-hidden')) return false;
      if (el.closest('details:not([open])') && !el.closest('summary')) return false;
      for (let p: Element | null = el; p; p = p.parentElement) {
        const position = getComputedStyle(p).position;
        if (position === 'sticky' || position === 'fixed') return false;
      }
      return true;
    };
    const label = (el: Element) =>
      `${el instanceof HTMLElement && el.dataset.testid ? `#${el.dataset.testid} ` : ''}${(
        el.textContent ||
        el.getAttribute('aria-label') ||
        el.tagName
      )
        .trim()
        .replace(/\s+/g, ' ')
        .slice(0, 30)}`;

    for (const el of document.querySelectorAll('*')) {
      const cs = getComputedStyle(el);
      if (
        (cs.overflowX === 'auto' || cs.overflowX === 'scroll') &&
        el.scrollWidth > el.clientWidth + 1 &&
        shownBox(el) &&
        !el.closest('.preview')
      )
        issues.push(
          `.${[...el.classList].join('.')} scrolls sideways (${String(el.scrollWidth)} > ${String(el.clientWidth)})`,
        );
    }

    // Cut off by a box that hides its overflow (not one that scrolls, where being out of view is normal).
    const CONTROLS = 'button, input:not([type=hidden]), select, textarea, a, [role=tab]';
    for (const el of document.querySelectorAll(CONTROLS)) {
      if (!counts(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      for (let p = el.parentElement; p && p !== root; p = p.parentElement) {
        const cs = getComputedStyle(p);
        const scrolls = [cs.overflowX, cs.overflowY].some((o) => o === 'auto' || o === 'scroll');
        if (scrolls) break;
        if ([cs.overflowX, cs.overflowY].some((o) => o === 'hidden' || o === 'clip')) {
          const q = p.getBoundingClientRect();
          if (r.left < q.left - 2 || r.right > q.right + 2 || r.top < q.top - 2 || r.bottom > q.bottom + 2)
            issues.push(`"${label(el)}" is cut off by .${[...p.classList].join('.')}`);
          break;
        }
      }
    }

    const controls = [...document.querySelectorAll(`${CONTROLS}, label, .badge, h2, h3`)]
      .filter(counts)
      .map((el) => ({ el, box: shownBox(el) }))
      .filter(
        (c): c is { el: Element; box: { l: number; t: number; r: number; b: number } } => c.box !== null,
      );
    for (let i = 0; i < controls.length; i++) {
      for (let j = i + 1; j < controls.length; j++) {
        const a = controls[i];
        const b = controls[j];
        if (!a || !b || a.el.contains(b.el) || b.el.contains(a.el)) continue;
        const x = Math.min(a.box.r, b.box.r) - Math.max(a.box.l, b.box.l);
        const y = Math.min(a.box.b, b.box.b) - Math.max(a.box.t, b.box.t);
        if (x > 2 && y > 2) issues.push(`"${label(a.el)}" overlaps "${label(b.el)}"`);
      }
    }
    return [...new Set(issues)];
  });
}

async function openDetails(page: Page, testId: string): Promise<void> {
  const details = page.getByTestId(testId);
  if ((await details.getAttribute('open')) === null) await details.locator('summary').first().click();
}

/** Every screen, in the states where the layout is the most crowded. */
const SCREENS: [string, (page: Page) => Promise<void>][] = [
  ['Home', (p) => p.getByTestId('nav-home').click()],
  [
    'Editor: profile',
    async (p) => {
      await p.getByTestId('nav-editor').click();
      await p.getByTestId('tree-profile').click();
    },
  ],
  [
    'Editor: a section with an item and its structure open',
    async (p) => {
      await p.getByTestId('tree-experience').click();
      const card = p.locator('[data-testid^="item-"]').first();
      if ((await card.locator('details').getAttribute('open')) === null)
        await card.locator('summary').click();
      await openDetails(p, 'section-structure');
    },
  ],
  ['Editor: side panel folded', (p) => p.getByTestId('aside-fold').click()],
  ['Editor: side panel unfolded', (p) => p.getByTestId('aside-unfold').click()],
  ['Editor: translations', (p) => p.getByTestId('aside-tab-translations').click()],
  [
    'Variants: settings',
    async (p) => {
      await p.getByTestId('nav-variants').click();
      await p.getByTestId('variant-tab-settings').click();
    },
  ],
  ['Variants: content', (p) => p.getByTestId('variant-tab-content').click()],
  ['Variants: compare', (p) => p.getByTestId('variant-tab-compare').click()],
  ['Variants: offer', (p) => p.getByTestId('variant-tab-offer').click()],
  ['Themes', (p) => p.getByTestId('nav-themes').click()],
  [
    'Export: one file, properties open',
    async (p) => {
      await p.getByTestId('nav-export').click();
      await p.getByTestId('export-mode-single').click();
      const toggle = p.getByTestId('meta-toggle');
      if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
    },
  ],
  ['Export: batch', (p) => p.getByTestId('export-mode-batch').click()],
  ['Export: inspect a file', (p) => p.getByTestId('export-mode-inspect').click()],
  ['Settings', (p) => p.getByTestId('nav-settings').click()],
];

async function walk(size: string): Promise<string[]> {
  const found: string[] = [];
  for (const [name, show] of SCREENS) {
    await show(ctx.window);
    await ctx.window.waitForTimeout(250);
    for (const issue of await problems(ctx.window)) found.push(`${size} · ${name}: ${issue}`);
  }
  return found;
}

test('English at 1500×800, 1280×720 and 1024×640: nothing overlaps or scrolls sideways', async () => {
  test.setTimeout(120_000);
  const found: string[] = [];
  // Largest first: a window shrinks reliably; the largest is skipped on a screen too small for it.
  for (const [width, height] of [
    [1500, 800],
    [1280, 720],
    [1024, 640],
  ] as const) {
    const [w, h] = await resize(width, height);
    if (w !== width || h !== height) {
      expect(width, 'only a size larger than this screen may be skipped').toBeGreaterThan(1024);
      continue;
    }
    found.push(...(await walk(`${String(width)}×${String(height)}`)));
  }
  expect(found).toEqual([]);
});

async function walkTranslations(size: string): Promise<string[]> {
  const found: string[] = [];
  for (const language of ['es', 'pt'] as const) {
    await ctx.window.getByTestId('nav-home').click();
    await ctx.window.getByTestId('ui-language').selectOption(language);
    await expect(ctx.window.locator('html')).toHaveAttribute('lang', language);
    found.push(...(await walk(`${language} ${size}`)));
  }
  return found;
}

test('Spanish and Portuguese at the smallest window', async () => {
  test.setTimeout(120_000);
  expect(await resize(1024, 640)).toEqual([1024, 640]);
  expect(await walkTranslations('1024×640')).toEqual([]);
});

test('Spanish and Portuguese with wider letters', async () => {
  test.setTimeout(120_000);
  expect(await resize(1024, 640)).toEqual([1024, 640]);
  // DejaVu Sans is what a Linux without a font of its own shows; Verdana (Windows, macOS) is as wide.
  const setFont = (font: string) =>
    ctx.window.evaluate((value) => {
      document.documentElement.style.setProperty('--font-ui', value);
    }, font);
  await setFont("'DejaVu Sans', Verdana, sans-serif");
  try {
    expect(await walkTranslations('1024×640, wide letters')).toEqual([]);
  } finally {
    await setFont('');
  }
});

test('the fold keeps keyboard focus on its button and is remembered after a restart', async () => {
  const { window } = ctx;
  await window.getByTestId('nav-editor').click();
  const toggle = window.locator('.aside-fold');
  await toggle.focus();
  await window.keyboard.press('Enter');
  await expect(window.getByTestId('editor-aside')).toHaveAttribute('data-folded', 'true');
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  // Spoken without its arrow; shown with it (the manual quotes the visible label). The test before left the
  // interface in Portuguese.
  await expect(toggle).toHaveAttribute('aria-label', 'Pré-visualização');
  await expect(toggle).toHaveText('⇤ Pré-visualização');
  await ctx.close();

  const again = await launchApp({ userDataDir: dir, seed: null });
  try {
    await again.window.getByTestId('nav-editor').click();
    await expect(again.window.getByTestId('editor-aside')).toHaveAttribute('data-folded', 'true');
    await again.window.getByTestId('aside-unfold').click();
    await expect(again.window.getByTestId('aside-fold')).toBeFocused();
    await expect(again.window.getByTestId('preview-status')).toBeVisible();
  } finally {
    await again.close();
  }
});
