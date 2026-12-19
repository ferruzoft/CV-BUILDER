import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  FIXTURE_PATH,
  launchApp,
  launchWithFixtureProject,
  waitForSaved,
  type CvJson,
} from './helpers/launch';

/** Same id scheme as fieldDomId() in the renderer store. */
const fieldId = (sectionId: string, itemId: string, field: string) =>
  `[id="f__${sectionId}__${itemId}__${field}__-"]`;
const profileField = (field: string) => `[id="f__profile__-__${field}__-"]`;

function item(doc: CvJson, sectionId: string, itemId: string) {
  return doc.sections.find((s) => s.id === sectionId)?.items.find((i) => i.id === itemId);
}

async function openItem(window: Page, itemId: string) {
  const card = window.getByTestId(`item-${itemId}`);
  if ((await card.locator('details').getAttribute('open')) === null) await card.locator('summary').click();
}

test.describe.configure({ mode: 'serial' });

test('first launch offers the seed and imports it into the editor', async () => {
  const ctx = await launchApp();
  try {
    const { window } = ctx;
    await expect(window.getByTestId('welcome')).toBeVisible();
    await expect(window.getByTestId('welcome-import-candidate')).toHaveText(/cv-fixture\.json/);
    await window.getByTestId('welcome-import-candidate').click();

    await expect(window.locator(profileField('name'))).toHaveValue('Ana Lucía Ejemplo Núñez');
    await expect(window.getByTestId('tree-experience')).toBeVisible();
    await expect(window.getByTestId('preview')).toBeVisible();

    const saved = ctx.readProject();
    expect(saved.schemaVersion).toBe(3);
    expect(saved.locales.available).toEqual(['en', 'es', 'pt']);
  } finally {
    await ctx.dispose();
  }
});

test('edits a field in one language, autosaves, and persists across restarts', async () => {
  const first = await launchWithFixtureProject();
  const { userDataDir } = first;
  try {
    const { window } = first;
    await window.getByTestId('locale-es').click();
    await window.getByTestId('tree-summary').click();
    await openItem(window, 'summary');
    const summary = window.locator(fieldId('summary', 'summary', 'text'));
    await summary.fill('Resumen editado en español con acentos: ñandú, acción.');
    // While editing in es, the English text is shown as reference.
    await expect(window.getByTestId('section-form-summary')).toContainText('QA engineer with 9+ years');
    await waitForSaved(window);

    const saved = item(first.readProject(), 'summary', 'summary')?.values.text as Record<string, string>;
    expect(saved.es).toBe('Resumen editado en español con acentos: ñandú, acción.');
    expect(saved.en).toMatch(/^QA engineer with 9\+ years/);
    await first.close();

    const second = await launchApp({ userDataDir });
    try {
      await expect(second.window.getByTestId('welcome')).toHaveCount(0);
      await second.window.getByTestId('locale-es').click();
      await second.window.getByTestId('tree-summary').click();
      await openItem(second.window, 'summary');
      await expect(second.window.locator(fieldId('summary', 'summary', 'text'))).toHaveValue(
        'Resumen editado en español con acentos: ñandú, acción.',
      );
    } finally {
      await second.close();
    }
  } finally {
    await first.close();
    rmSync(userDataDir, { recursive: true, force: true });
  }
});

test('pending changes are saved when the window closes before the autosave delay', async () => {
  const ctx = await launchWithFixtureProject();
  try {
    const { window } = ctx;
    await window.locator(profileField('name')).fill('Ana Ejemplo (cerrado rápido)');
    // Close immediately: the main process asks the renderer to flush before closing.
    await ctx.close();
    expect(ctx.readProject().profile.name).toBe('Ana Ejemplo (cerrado rápido)');
  } finally {
    await ctx.dispose();
  }
});

test('changes a half-star rating', async () => {
  const ctx = await launchWithFixtureProject();
  try {
    const { window } = ctx;
    await window.getByTestId('tree-skills').click();
    await openItem(window, 'cypress');
    const slider = window.locator(fieldId('skills', 'cypress', 'rating'));
    await slider.fill('2.5');
    await expect(window.getByTestId('item-cypress')).toContainText('2.5');
    await waitForSaved(window);
    expect(item(ctx.readProject(), 'skills', 'cypress')?.values.rating).toBe(2.5);
  } finally {
    await ctx.dispose();
  }
});

test('adding a content language lists pending translations and jumps to them', async () => {
  const ctx = await launchWithFixtureProject();
  try {
    const { window } = ctx;
    await window.getByTestId('aside-tab-translations').click();
    const panel = window.getByTestId('translation-panel');
    await expect(panel.getByTestId('gap-profile-headline')).toHaveCount(0);

    await window.getByTestId('add-locale').click();
    await window.getByTestId('new-locale-input').fill('fr');
    await window.getByTestId('new-locale-input').press('Enter');
    await expect(window.getByTestId('locale-fr')).toHaveAttribute('aria-selected', 'true');
    await waitForSaved(window);
    expect(ctx.readProject().locales.available).toEqual(['en', 'es', 'pt', 'fr']);

    // The profile headline is pending in French: jump to it and translate it.
    await panel.getByTestId('gap-profile-headline').click();
    const headline = window.locator(profileField('headline'));
    await expect(headline).toBeFocused();
    await headline.fill('Ingénieure QA senior');
    await waitForSaved(window);
    expect(ctx.readProject().profile.headline.fr).toBe('Ingénieure QA senior');
    await expect(panel.getByTestId('gap-profile-headline')).toHaveCount(0);

    // Invalid codes are rejected with a message.
    await window.getByTestId('add-locale').click();
    await window.getByTestId('new-locale-input').fill('Français');
    await window.getByTestId('new-locale-input').press('Enter');
    await expect(window.getByRole('alert')).toBeVisible();
  } finally {
    await ctx.dispose();
  }
});

test('adds an experience entry with a current period', async () => {
  const ctx = await launchWithFixtureProject();
  try {
    const { window } = ctx;
    await window.getByTestId('tree-experience').click();
    await window.getByTestId('add-item').click();
    await waitForSaved(window);
    const created = ctx
      .readProject()
      .sections.find((s) => s.id === 'experience')
      ?.items.at(-1);
    expect(created?.id).toMatch(/^experience-[a-z0-9]{6}$/);
    const id = created?.id ?? '';

    await window.locator(fieldId('experience', id, 'company')).fill('Ejemplo Labs');
    await window.locator(fieldId('experience', id, 'role')).fill('QA Lead');
    await window.locator(`[id="f__experience__${id}__period__-__start"]`).fill('2026-01');
    await window.locator(`[id="f__experience__${id}__period__-__current"]`).check();
    // Invalid dates are not stored.
    await waitForSaved(window);
    const stored = item(ctx.readProject(), 'experience', id);
    expect(stored?.values.company).toEqual({ en: 'Ejemplo Labs' });
    expect(stored?.values.period).toEqual({ start: '2026-01', end: null });
  } finally {
    await ctx.dispose();
  }
});

test('can start with an empty CV, and the app offers no seed file it finds on its own', async () => {
  // The old automatic discovery looked here (ADR 0016 removed it): a seed in the profile must not be offered.
  const userDataDir = mkdtempSync(join(tmpdir(), 'cv-builder-e2e-'));
  copyFileSync(FIXTURE_PATH, join(userDataDir, 'cv-seed.json'));
  const ctx = await launchApp({ seed: null, userDataDir });
  try {
    const { window } = ctx;
    await expect(window.getByTestId('welcome-import-candidate')).toHaveCount(0);
    await window.getByTestId('welcome-empty').click();
    await expect(window.getByTestId('tree-experience')).toBeVisible();
    const saved = ctx.readProject();
    expect(saved.profile.name).toBe('');
    expect(saved.sections.every((s) => s.items.length === 0)).toBe(true);
  } finally {
    await ctx.dispose();
  }
});
