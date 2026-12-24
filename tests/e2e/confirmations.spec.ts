/**
 * Confirm before acting, report when done (ADR 0036): every action that deletes, replaces or writes files asks in the
 * window's own dialog, cancelling changes nothing, and success is said in one notice — with Undo where the editor can
 * undo and "Show in folder" for exports.
 */
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import {
  cancelDialog,
  confirmDialog,
  launchWithFixtureProject,
  waitForSaved,
  type LaunchedApp,
} from './helpers/launch';

let ctx: LaunchedApp;
let exportDir: string;

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  exportDir = mkdtempSync(join(tmpdir(), 'cv-builder-confirm-'));
  ctx = await launchWithFixtureProject({ exportDir });
});

test.afterAll(async () => {
  await ctx.dispose();
  rmSync(exportDir, { recursive: true, force: true });
});

const section = (id: string) => ctx.readProject().sections.find((s) => s.id === id);

test('the dialog: Cancel has the focus, Escape and Cancel change nothing, the rest of the window is inert', async () => {
  const { window } = ctx;
  await window.getByTestId('nav-editor').click();
  await window.getByTestId('tree-experience').click();
  const before = section('experience')?.items.length ?? 0;
  const cards = window.locator('.item-card');
  // Cards are folded: open the first one to reach its Delete button.
  await cards.first().locator('summary').click();

  await cards.first().getByTestId('item-remove').click();
  const dialog = window.getByTestId('confirm-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId('confirm-cancel')).toBeFocused();
  // Cancel comes before the action button.
  const order = await dialog
    .locator('button')
    .evaluateAll((buttons) => buttons.map((b) => b.getAttribute('data-testid')));
  expect(order).toEqual(['confirm-cancel', 'confirm-ok']);
  // A modal dialog: the page behind cannot be clicked.
  expect(await window.evaluate(() => document.querySelector('dialog[open]')?.matches(':modal'))).toBe(true);

  await window.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(cards).toHaveCount(before);

  await cards.first().getByTestId('item-remove').click();
  await cancelDialog(window);
  await expect(cards).toHaveCount(before);
  // Focus goes back to the button that asked.
  await expect(cards.first().getByTestId('item-remove')).toBeFocused();
  expect(section('experience')?.items.length).toBe(before);
});

test('deleting an item asks, says it is done, and Undo brings it back', async () => {
  const { window } = ctx;
  const cards = window.locator('.item-card');
  const before = await cards.count();
  await cards.first().getByTestId('item-remove').click();
  await confirmDialog(window);
  await expect(cards).toHaveCount(before - 1);
  const notice = window.getByTestId('action-notice');
  await expect(notice).toHaveAttribute('data-kind', 'success');
  await window.getByTestId('notice-undo').click();
  await expect(cards).toHaveCount(before);
  await waitForSaved(window);
  expect(section('experience')?.items.length).toBe(before);
});

test('deleting a field and a section ask with their impact, and can be undone', async () => {
  const { window } = ctx;
  await window.getByTestId('section-structure').locator('summary').click();
  await window.getByTestId('field-remove-location').click();
  // The impact of the change is the dialog's text.
  await expect(window.getByTestId('confirm-dialog').locator('p')).not.toHaveText('');
  await confirmDialog(window);
  await expect(window.getByTestId('field-row-location')).toHaveCount(0);
  await window.getByTestId('notice-undo').click();
  await expect(window.getByTestId('field-row-location')).toBeVisible();

  await window.getByTestId('section-remove').click();
  // The impact sentence of the section (its items), in the dialog's text.
  await expect(window.getByTestId('confirm-dialog').locator('p')).not.toHaveText('');
  await confirmDialog(window);
  await expect(window.getByTestId('tree-experience')).toHaveCount(0);
  await window.getByTestId('notice-undo').click();
  await expect(window.getByTestId('tree-experience')).toBeVisible();
  await waitForSaved(window);
  expect(section('experience')).toBeDefined();
});

test('removing a language asks first, and Undo brings it back', async () => {
  const { window } = ctx;
  const nonDefault = ctx.readProject().locales.available.find((l) => l !== ctx.readProject().locales.default);
  if (!nonDefault) throw new Error('the fixture has one language');
  await window.getByTestId('tree-profile').click();
  await window.getByTestId(`locale-${nonDefault}`).click();
  await window.getByTestId('locale-remove').click();
  await cancelDialog(window);
  expect(ctx.readProject().locales.available).toContain(nonDefault);
  await window.getByTestId('locale-remove').click();
  await confirmDialog(window);
  await expect(window.getByTestId(`locale-${nonDefault}`)).toHaveCount(0);
  await expect(window.getByTestId('action-notice-text')).toContainText(nonDefault);
  await window.getByTestId('notice-undo').click();
  await expect(window.getByTestId(`locale-${nonDefault}`)).toBeVisible();
});

test('deleting a variant asks first, and Undo brings it back', async () => {
  const { window } = ctx;
  await window.getByTestId('nav-variants').click();
  await window.getByTestId('variant-new').click();
  const radios = window.locator('[data-testid^="variant-select-"]');
  const count = await radios.count();
  await window.getByTestId('variant-delete').click();
  await confirmDialog(window);
  await expect(radios).toHaveCount(count - 1);
  await window.getByTestId('notice-undo').click();
  await expect(radios).toHaveCount(count);
});

test('exporting asks first; cancelling writes nothing; the notice offers the folder', async () => {
  const { window } = ctx;
  await window.getByTestId('nav-export').click();
  await window.getByTestId('export-run').click();
  await expect(window.getByTestId('confirm-dialog')).toContainText('PDF');
  await cancelDialog(window);
  // Nothing was asked of main: no file, no result.
  await window.waitForTimeout(300);
  expect(readdirSync(exportDir)).toEqual([]);
  await expect(window.getByTestId('export-result')).toHaveCount(0);

  await window.getByTestId('export-run').click();
  await confirmDialog(window);
  await expect(window.getByTestId('export-result')).toHaveAttribute('data-status', 'saved', {
    timeout: 60_000,
  });
  expect(readdirSync(exportDir).filter((f) => f.endsWith('.pdf'))).toHaveLength(1);
  const notice = window.getByTestId('action-notice');
  await expect(notice).toHaveAttribute('data-kind', 'success');
  await expect(window.getByTestId('notice-open-folder')).toBeVisible();
  await window.getByTestId('action-notice-close').click();
  await expect(notice).toHaveCount(0);
});

test('a batch export asks first, with the number of files', async () => {
  const { window } = ctx;
  await window.getByTestId('export-mode-batch').click();
  const count = await window.getByTestId('batch-plan').getAttribute('data-count');
  await window.getByTestId('batch-run').click();
  await expect(window.getByTestId('confirm-dialog')).toContainText(count ?? '?');
  await cancelDialog(window);
  await expect(window.getByTestId('batch-results')).toHaveCount(0);
});

test('restoring a backup and importing a project zip ask first; cancelling changes nothing', async () => {
  const { window } = ctx;
  await window.getByTestId('nav-settings').click();
  await window.getByTestId('backup-now').click();
  const rows = window.getByTestId('backup-row');
  // The list reloads after the copy is made: count once the new copy is in it.
  await expect(window.locator('[data-testid="backup-row"][data-reason="manual"]')).toHaveCount(1);
  const before = await rows.count();
  await rows.first().getByTestId('backup-restore').click();
  await expect(window.getByTestId('confirm-dialog')).toBeVisible();
  await cancelDialog(window);
  await expect(rows).toHaveCount(before);
  await expect(window.locator('[data-testid="backup-row"][data-reason="before-restore"]')).toHaveCount(0);

  await window.getByTestId('zip-import').click();
  await cancelDialog(window);
  await expect(window.getByTestId('zip-message')).toHaveCount(0);
});

test('the notice stays while the pointer is on it', async () => {
  const { window } = ctx;
  await window.getByTestId('nav-editor').click();
  await window.getByTestId('tree-experience').click();
  const card = window.locator('.item-card').first();
  await card.locator('summary').click();
  await card.getByTestId('item-remove').click();
  await confirmDialog(window);
  const notice = window.getByTestId('action-notice');
  await notice.hover();
  // Longer than a notice lasts on its own (10 s).
  await window.waitForTimeout(11_000);
  await expect(notice).toBeVisible();
  await window.getByTestId('notice-undo').click();
  await expect(notice).toHaveCount(0);
});

test('a theme that could not be deleted says so (SA-20261223-30)', async () => {
  const { app, window } = ctx;
  await window.getByTestId('nav-themes').click();
  await window.getByTestId('theme-save-as').click();
  await window.getByTestId('theme-new-name').fill('Mine');
  await window.getByTestId('theme-save-new').click();
  await expect(window.getByTestId('theme-delete')).toBeVisible();
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler('themes:delete');
    ipcMain.handle('themes:delete', () => ({ ok: false }));
  });
  await window.getByTestId('theme-delete').click();
  await confirmDialog(window);
  await expect(window.getByTestId('theme-editor').getByRole('alert')).toContainText('Mine');
  await expect(window.getByTestId('theme-delete')).toBeVisible();
});

test('a call that fails says so, also where the screen does not expect it (SA-20261223-30)', async () => {
  const { app, window } = ctx;
  await window.getByTestId('nav-settings').click();
  await window.getByTestId('backup-now').click();
  await expect(window.getByTestId('backup-row').first()).toBeVisible();
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler('backups:restore');
    ipcMain.handle('backups:restore', () => {
      throw new Error("EPERM: operation not permitted, rename 'cv.json'");
    });
  });
  await window.getByTestId('backup-restore').first().click();
  await confirmDialog(window);
  const notice = window.getByTestId('action-notice');
  await expect(notice).toHaveAttribute('data-kind', 'error');
  await expect(notice).toContainText("EPERM: operation not permitted, rename 'cv.json'");
  await expect(notice).not.toContainText('Error invoking remote method');
});
