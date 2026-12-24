/**
 * A project file within every limit whose values do not fit their fields, opened in the real app: every screen still
 * shows, and one that fails anyway does not take the window with it (SA-20261223-25, second review).
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { launchApp, launchWithFixtureProject } from './helpers/launch';

const TYPES = ['text', 'longText', 'date', 'dateRange', 'url', 'number', 'rating', 'tags', 'list', 'select'];
const TRANSLATABLE = ['text', 'longText', 'tags', 'list'];
const WRONG: unknown[] = [
  'text',
  7,
  true,
  null,
  ['a', 1, null, { en: 'b' }],
  [{ en: 5 }, { en: ['c'] }],
  { en: 'one', es: 2 },
  { en: ['a', 2, null] },
  { start: 2020, end: 2021 },
  { start: {}, end: [] },
];
const SCREENS = ['home', 'editor', 'variants', 'themes', 'export', 'settings'] as const;

/** A CV with a section per field type, one item per wrong value in it. */
function misfit(): string {
  const label = { en: 'Label', es: 'Etiqueta' };
  const fields = TYPES.flatMap((type) =>
    (TRANSLATABLE.includes(type) ? [true, false] : [false]).map((translatable) => ({ type, translatable })),
  );
  return JSON.stringify({
    schemaVersion: 3,
    locales: { available: ['en', 'es', 'fr-12'], default: 'en' },
    profile: { name: 'Jane Example', headline: label, location: {}, phone: '', email: '', links: [] },
    metadata: {
      title: { en: 'CV {constructor}' },
      subject: {},
      author: '',
      keywords: {},
      description: {},
      customProperties: [],
    },
    ratingLevels: [{ id: 'l', min: 0, label }],
    sections: fields.map(({ type, translatable }, s) => ({
      id: `s${String(s)}`,
      title: label,
      type: 'entries',
      visible: true,
      sortMode: 'auto',
      fields: ['constructor', 'other'].map((id) => ({
        id,
        label,
        type,
        translatable,
        required: false,
        visible: true,
        ...(id === 'other' ? { role: 'title' } : {}),
        ...(type === 'select' ? { options: [{ id: 'a', label }] } : {}),
      })),
      items: WRONG.map((value, i) => ({ id: `i${String(i)}`, visible: true, values: { other: value } })),
    })),
    variants: [{ id: 'v', name: 'V', locale: 'en', themeId: 'minimal-ats', pageSize: 'A4' }],
  });
}

test('values that do not fit their fields leave every screen working', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'cv-misfit-'));
  const file = join(dir, 'misfit.json');
  writeFileSync(file, misfit());
  const launched = await launchApp({ seed: file });
  const { window } = launched;
  try {
    await window.getByTestId('welcome-import-candidate').click();
    await expect(window.getByTestId('nav-editor')).toBeVisible();
    for (const screen of SCREENS) {
      await window.getByTestId(`nav-${screen}`).click();
      await expect(window.getByTestId(`nav-${screen}`)).toHaveAttribute('aria-current', 'page');
      await expect(window.getByTestId('screen-failure')).toHaveCount(0);
    }
    // The form of every item, which reads each value to edit it.
    await window.getByTestId('nav-editor').click();
    for (let s = 0; s < 14; s++) {
      await window.getByTestId(`tree-s${String(s)}`).click();
      const cards = window.locator('[data-testid^="item-"] details');
      await expect(cards).toHaveCount(WRONG.length);
      await cards.evaluateAll((all) => {
        for (const card of all) (card as HTMLDetailsElement).open = true;
      });
      await expect(window.getByTestId('screen-failure')).toHaveCount(0);
    }
  } finally {
    await launched.dispose();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a screen that fails says so, and the rest of the window goes on', async () => {
  const launched = await launchWithFixtureProject();
  const { window } = launched;
  try {
    await window.getByTestId('nav-settings').click();
    // No file is known to do it: the page's own JavaScript is broken instead, under what the Home screen computes.
    await window.evaluate(() => {
      const page = window as unknown as { restore: () => void };
      const original = Array.prototype.flatMap;
      page.restore = () => {
        Array.prototype.flatMap = original;
      };
      Array.prototype.flatMap = () => {
        throw new Error('broken on purpose');
      };
    });
    await window.getByTestId('nav-home').click();
    await expect(window.getByTestId('screen-failure')).toBeVisible();
    await window.getByTestId('screen-settings').click();
    await expect(window.getByTestId('screen-failure')).toHaveCount(0);
    await expect(window.getByTestId('backups')).toBeVisible();

    await window.getByTestId('nav-home').click();
    await expect(window.getByTestId('screen-failure')).toBeVisible();
    await window.evaluate(() => {
      (window as unknown as { restore: () => void }).restore();
    });
    await window.getByTestId('screen-retry').click();
    await expect(window.getByTestId('home-continue')).toBeVisible();
  } finally {
    await launched.dispose();
  }
});
