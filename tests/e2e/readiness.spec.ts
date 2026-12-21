import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { FIXTURE_PATH, launchApp, launchWithFixtureProject } from './helpers/launch';

/** CV readiness (backlog item 21, ADR 0029): the ring, the checklist, its fixes and the milestones. */

const milestoneSaved = (dir: string): unknown =>
  (JSON.parse(readFileSync(join(dir, 'preferences.json'), 'utf8')) as { readinessMilestone?: unknown })
    .readinessMilestone;

/** A new profile with the interface in `language` (the system's could be any). */
function profile(language: string, extra: Record<string, unknown> = {}): string {
  const dir = mkdtempSync(join(tmpdir(), 'cvb-readiness-'));
  writeFileSync(
    join(dir, 'preferences.json'),
    JSON.stringify({ language, appearance: 'system', tutorialDone: true, ...extra }),
  );
  return dir;
}

test('the fixture: a figure once the preview knows the length, the 80 % note once, and fixes that lead there', async () => {
  const ctx = await launchWithFixtureProject({ userDataDir: profile('en') });
  const { window } = ctx;
  try {
    // Main language, minimal-ats: only the mixed date formats are left (85 of 90 points).
    const ring = window.getByTestId('readiness-open');
    await expect(ring).toHaveAttribute('data-percent', '94');
    await expect(ring).toContainText('CV readiness');
    await expect(window.getByTestId('readiness-badge')).toHaveCount(0);

    // 80 % reached for the first time: a note (not a dialog), remembered in main's preferences.
    const note = window.getByTestId('readiness-milestone');
    await expect(note).toHaveAttribute('data-milestone', '80');
    await expect(window.getByTestId('readiness-live')).toHaveAttribute('role', 'status');
    await expect(window.getByTestId('readiness-live')).toContainText('80% ready');
    await expect.poll(() => milestoneSaved(ctx.userDataDir)).toBe(80);
    await window.getByTestId('readiness-milestone-close').click();
    await expect(note).toHaveCount(0);

    // The checklist: next steps with what each adds, what is done, what does not count.
    await ring.click();
    const dialog = window.getByTestId('readiness-dialog');
    await expect(dialog).toBeVisible();
    await expect(window.getByTestId('readiness-next-dateFormats')).toContainText('Earlier Experience');
    await expect(window.getByTestId('readiness-next-dateFormats-gain')).toHaveText('+6%');
    await expect(window.getByTestId('readiness-done-pageCount')).toContainText('2 pages');
    await expect(window.getByTestId('readiness-na-translations')).toContainText('main language');
    await expect(window.getByTestId('readiness-done')).toContainText('Done (15)');
    // Escape closes it, like any dialog.
    await window.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    // "Open it" goes to the section to fix.
    await ring.click();
    await window.getByTestId('readiness-next-dateFormats-fix').click();
    await expect(dialog).toBeHidden();
    await expect(window.getByTestId('tree-earlier-experience')).toHaveAttribute('aria-current', 'true');

    // Home shows the same figure with the next step spelled out.
    await window.getByTestId('nav-home').click();
    await expect(window.getByTestId('readiness-open')).toHaveAttribute('data-percent', '94');
    await expect(window.getByTestId('readiness-next-step')).toContainText('Consistent dates');
  } finally {
    await ctx.close();
  }

  // A milestone is celebrated once: not again after a restart.
  const again = await launchApp({ userDataDir: ctx.userDataDir, seed: null });
  try {
    await expect(again.window.getByTestId('readiness-open')).toHaveAttribute('data-percent', '94');
    await expect(again.window.getByTestId('readiness-milestone')).toHaveCount(0);
  } finally {
    await again.dispose();
  }
});

test('a blank CV: a low figure, the biggest gains first, each fix leading to its field or section', async () => {
  const ctx = await launchApp({ seed: null, userDataDir: profile('en') });
  const { window } = ctx;
  try {
    await window.getByTestId('welcome-empty').click();
    const ring = window.getByTestId('readiness-open');
    await expect(ring).toBeVisible();
    expect(Number(await ring.getAttribute('data-percent'))).toBeLessThan(40);
    await expect(window.getByTestId('readiness-milestone')).toHaveCount(0);

    await ring.click();
    await expect(window.getByTestId('readiness-next').locator('li').first()).toHaveAttribute(
      'data-criterion',
      'summary',
    );
    // A field of the profile: the cursor lands in it.
    await window.getByTestId('readiness-next-name-fix').click();
    await expect(window.locator('#f__profile__-__name__-')).toBeFocused();

    // The summary section exists but is empty: "Open it" selects it.
    await ring.click();
    await window.getByTestId('readiness-next-summary-fix').click();
    await expect(window.getByTestId('tree-summary')).toHaveAttribute('aria-current', 'true');
  } finally {
    await ctx.dispose();
  }
});

test('fixes that change the CV: "Add the section" adds a standard one (undoable); translations open their panel', async () => {
  // The fixture without its summary, and with one text missing in Spanish.
  const seed = JSON.parse(readFileSync(FIXTURE_PATH, 'utf8')) as {
    summary?: unknown;
    person: { headline: Record<string, string> };
  };
  delete seed.summary;
  delete seed.person.headline.es;
  const dir = mkdtempSync(join(tmpdir(), 'cvb-readiness-seed-'));
  const seedPath = join(dir, 'seed.json');
  writeFileSync(seedPath, JSON.stringify(seed));

  const ctx = await launchWithFixtureProject({ userDataDir: profile('en'), seed: seedPath });
  const { window } = ctx;
  try {
    const ring = window.getByTestId('readiness-open');
    await expect(window.getByTestId('tree-summary')).toHaveCount(0);
    await ring.click();
    await expect(window.getByTestId('readiness-next-summary')).toContainText('add a Summary section');
    await expect(window.getByTestId('readiness-next-summary-fix')).toHaveText('Add the section');
    await window.getByTestId('readiness-next-summary-fix').click();
    await expect(window.getByTestId('tree-summary')).toHaveAttribute('aria-current', 'true');
    // Undoable like any edit.
    await window.keyboard.press('Control+z');
    await expect(window.getByTestId('tree-summary')).toHaveCount(0);

    // In Spanish, the headline is missing: the fix opens the translations panel.
    await window.getByTestId('locale-es').click();
    await ring.click();
    await expect(window.getByTestId('readiness-next-translations')).toContainText('1 text is not translated');
    await window.getByTestId('readiness-next-translations-fix').click();
    await expect(window.getByTestId('aside-tab-translations')).toHaveAttribute('aria-selected', 'true');
    await expect(window.getByTestId('translation-panel')).toBeVisible();
  } finally {
    await ctx.dispose();
  }
});

test('in the interface language: Portuguese', async () => {
  const ctx = await launchWithFixtureProject({ userDataDir: profile('pt', { readinessMilestone: 100 }) });
  const { window } = ctx;
  try {
    const ring = window.getByTestId('readiness-open');
    await expect(ring).toContainText('Preparo do currículo');
    await expect(ring).toContainText('94 %');
    // Every milestone already celebrated: no note.
    await expect(window.getByTestId('readiness-milestone')).toHaveCount(0);
    await ring.click();
    await expect(window.getByTestId('readiness-dialog')).toContainText('Próximos passos');
  } finally {
    await ctx.dispose();
  }
});
