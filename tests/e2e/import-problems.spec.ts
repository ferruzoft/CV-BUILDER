/**
 * A file that cannot be imported says which line to fix, what is wrong there, and lets the person copy it (ADR 0040);
 * one that can says what it had that is not in the CV (ADR 0042).
 */
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import JSZip from 'jszip';
import { confirmDialog, FIXTURE_PATH, launchApp, launchWithFixtureProject } from './helpers/launch';

const FIXTURE = readFileSync(FIXTURE_PATH, 'utf8');
const START = /"start": "\d{4}-\d{2}"/;
const BAD_DATE = FIXTURE.replace(START, '"start": "03/2024"');
const BAD_LINE = String(BAD_DATE.slice(0, BAD_DATE.indexOf('"03/2024"')).split('\n').length);

let dir: string;
test.beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'cv-builder-import-'));
});
test.afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const problems = (window: Page) => window.getByTestId('import-problem');

/** The person's own clipboard is left alone: what would go there is kept in main instead. */
async function copied(
  app: ElectronApplication,
  window: Page,
  button = 'import-problems-copy',
): Promise<string> {
  await app.evaluate(({ clipboard }) => {
    clipboard.writeText = (text: string) => {
      (globalThis as { copiedText?: string }).copiedText = text;
      return Promise.resolve();
    };
  });
  await window.getByTestId(button).click();
  await expect
    .poll(() => app.evaluate(() => (globalThis as { copiedText?: string }).copiedText))
    .toBeTruthy();
  return app.evaluate(() => (globalThis as { copiedText?: string }).copiedText ?? '');
}

test('a file with a mistake: the line, what to change, and importing it once fixed', async () => {
  const file = join(dir, 'mine.json');
  writeFileSync(file, BAD_DATE);
  const ctx = await launchApp({ seed: file });
  try {
    const { app, window } = ctx;
    await window.getByTestId('welcome-import-candidate').click();
    await expect(problems(window)).toHaveCount(1);
    await expect(problems(window)).toHaveAttribute('data-code', 'date');
    await expect(problems(window)).toContainText(BAD_LINE);
    await expect(problems(window)).toContainText('experience');
    await expect(problems(window).locator('code')).toContainText('"start": "03/2024"');
    // The alert is the sentence alone, so a screen reader does not read the whole list at once.
    await expect(window.getByRole('alert')).not.toContainText('03/2024');

    const text = await copied(app, window);
    expect(text).toContain(BAD_LINE);
    expect(text).toContain('"start": "03/2024"');

    // JSON that does not even parse: another kind of message, in the same place. It has not been copied yet.
    const status = window.getByTestId('import-problems').getByRole('status');
    await expect(status).not.toBeEmpty();
    writeFileSync(file, FIXTURE.replace(/,(\s*"start")/, '$1'));
    await window.getByTestId('welcome-import-candidate').click();
    await expect(problems(window)).toHaveAttribute('data-code', 'missingComma');
    await expect(status).toBeEmpty();

    writeFileSync(file, FIXTURE);
    await window.getByTestId('welcome-import-candidate').click();
    await expect(window.getByTestId('nav-editor')).toBeVisible();
    await expect(window.getByTestId('import-problems')).toHaveCount(0);
    await expect(window.getByTestId('left-out')).toHaveCount(0);
  } finally {
    await ctx.dispose();
  }
});

test('a project zip and a backup say it too, and the CV stays as it was', async () => {
  const zip = new JSZip();
  zip.file('cv-builder-project.json', '{ "format": "cv-builder-project", "version": 1 }');
  zip.file('cv.json', '{\n  "schemaVersion": 99\n}');
  const openFile = join(dir, 'project.zip');
  writeFileSync(openFile, await zip.generateAsync({ type: 'nodebuffer' }));
  const ctx = await launchWithFixtureProject({ openFile });
  try {
    const { window, userDataDir } = ctx;
    const before = ctx.readProject();
    await window.getByTestId('nav-settings').click();
    await window.getByTestId('zip-import').click();
    await confirmDialog(window);
    const inZip = window.getByTestId('project-zip').getByTestId('import-problem');
    await expect(inZip).toHaveAttribute('data-code', 'newerVersion');

    await window.getByTestId('backup-now').click();
    const row = window.getByTestId('backup-row').and(window.locator('[data-reason="manual"]'));
    await expect(row).toHaveCount(1);
    const backups = join(userDataDir, 'data', 'backups');
    const [name] = readdirSync(backups).filter((f) => f.startsWith('cv-manual-'));
    writeFileSync(join(backups, name ?? ''), BAD_DATE);
    await row.getByTestId('backup-restore').click();
    await confirmDialog(window);
    const inBackup = window.getByTestId('backups').getByTestId('import-problem');
    await expect(inBackup).toHaveAttribute('data-code', 'date');
    expect(ctx.readProject()).toEqual(before);
  } finally {
    await ctx.dispose();
  }
});

test("the app's own file, damaged by hand, says where when the app starts", async () => {
  const userDataDir = mkdtempSync(join(tmpdir(), 'cv-builder-e2e-'));
  mkdirSync(join(userDataDir, 'data'));
  writeFileSync(join(userDataDir, 'data', 'cv.json'), '{\n  "schemaVersion": 3,\n}\n');
  const ctx = await launchApp({ userDataDir, seed: null });
  try {
    await expect(problems(ctx.window)).toHaveAttribute('data-code', 'extraComma');
    await expect(problems(ctx.window)).toContainText('3');
    await expect(ctx.window.getByTestId('welcome-empty')).toBeVisible();
  } finally {
    await ctx.dispose();
  }
});

test('an accepted file with a misspelt key: imported, and what was left out is listed until it is dismissed', async () => {
  const file = join(dir, 'mine.json');
  writeFileSync(file, FIXTURE.replace('"experience":', '"experiencia":'));
  const ctx = await launchApp({ seed: file });
  try {
    const { app, window } = ctx;
    await window.getByTestId('welcome-import-candidate').click();
    await expect(window.getByTestId('nav-editor')).toBeVisible();
    const item = window.getByTestId('left-out-item');
    await expect(item).toHaveCount(1);
    await expect(item).toHaveAttribute('data-code', 'similar');
    await expect(item).toContainText('"experiencia"');
    await expect(item).toContainText('"experience"');
    await expect(item).toContainText(
      String(FIXTURE.slice(0, FIXTURE.indexOf('"experience":')).split('\n').length),
    );
    // The notice, which a screen reader announces, says that there is a list, and the list is read when wanted.
    await expect(window.getByTestId('notice')).toHaveAttribute('role', 'status');
    await expect(window.getByTestId('notice').locator('br')).toHaveCount(1);
    await expect(window.getByTestId('notice')).not.toContainText('experiencia');
    expect(await copied(app, window, 'left-out-copy')).toContain('experiencia');

    // It stays while the person looks at what is missing, and goes with the notice.
    await window.getByTestId('nav-editor').click();
    await expect(item).toBeVisible();
    await window.getByTestId('notice').getByRole('button').click();
    await expect(window.getByTestId('left-out')).toHaveCount(0);
  } finally {
    await ctx.dispose();
  }
});
