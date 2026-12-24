import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type * as PdfJs from 'pdfjs-dist';
import { expect, test, type Page } from '@playwright/test';
import { readDocxMetadata } from '../../src/core/export/docx-metadata';
import { readPdfMetadata } from '../../src/core/export/pdf-metadata';
import {
  confirmDialog,
  launchWithFixtureProject,
  openMetadata,
  ROOT,
  waitForSaved,
  type LaunchedApp,
} from './helpers/launch';

/** Text of a PDF in content order (pdf.js legacy build, as in export.spec.ts). */
async function pdfText(bytes: Uint8Array): Promise<string> {
  const pdfjs = (await import(
    pathToFileURL(join(ROOT, 'node_modules/pdfjs-dist/legacy/build/pdf.mjs')).href
  )) as typeof PdfJs;
  const task = pdfjs.getDocument({ data: bytes.slice() });
  const doc = await task.promise;
  let text = '';
  for (let n = 1; n <= doc.numPages; n++) {
    for (const item of (await (await doc.getPage(n)).getTextContent()).items) {
      if ('str' in item) text += item.str + (item.hasEOL ? '\n' : '');
    }
  }
  await task.destroy();
  return text;
}

async function exportCurrent(window: Page, format: 'pdf' | 'docx'): Promise<string> {
  await window.getByTestId(`export-format-${format}`).check();
  const fileName = (await window.getByTestId('export-filename').textContent()) ?? '';
  await window.getByTestId('export-run').click();
  await confirmDialog(window);
  const result = window.getByTestId('export-result');
  await expect(result).toHaveAttribute('data-status', 'saved', { timeout: 30_000 });
  await expect(result).toHaveAttribute('data-verified', 'true');
  return fileName;
}

let ctx: LaunchedApp;
let exportDir: string;
let secondId = '';

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  exportDir = mkdtempSync(join(tmpdir(), 'cv-builder-variants-'));
  ctx = await launchWithFixtureProject({ exportDir });
});

test.afterAll(async () => {
  await ctx.dispose();
  rmSync(exportDir, { recursive: true, force: true });
});

test('creates a variant that hides a section and an item, without touching the data', async () => {
  const { window } = ctx;
  await window.getByTestId('nav-variants').click();
  await expect(window.getByTestId('variant-select-general')).toBeChecked();
  await window.getByTestId('variant-duplicate').click();

  const radios = window.locator('[data-testid^="variant-select-"]');
  await expect(radios).toHaveCount(2);
  secondId = ((await radios.nth(1).getAttribute('data-testid')) ?? '').replace('variant-select-', '');
  await expect(radios.nth(1)).toBeChecked();

  await window.getByTestId('variant-name').fill('Remote QA Lead');
  await window.getByTestId('variant-target-role').fill('QA Lead');
  await window.getByTestId('variant-tab-content').click();
  await window.getByTestId('vsection-languages').uncheck();
  await window.getByText(/\(12\)/).click(); // open the skills items
  await window.getByTestId('vitem-skills-cypress').uncheck();
  await waitForSaved(window);

  const saved = ctx.readProject();
  expect(saved.variants.map((v) => v.name)).toEqual(['General', 'Remote QA Lead']);
  const second = saved.variants.find((v) => v.id === secondId);
  expect(second?.sections).toEqual({ languages: { visible: false }, skills: { items: { cypress: false } } });
  expect(saved.variants[0]?.sections).toBeUndefined();
  const skills = saved.sections.find((s) => s.id === 'skills');
  expect(skills?.items.some((i) => i.id === 'cypress')).toBe(true); // base data unchanged

  // The variant's preview follows it.
  await expect(window.getByTestId('preview-status')).toHaveAttribute('data-status', 'ready', {
    timeout: 30_000,
  });
});

test('compares two variants side by side', async () => {
  const { window } = ctx;
  await window.getByTestId('variant-tab-compare').click();
  await expect(window.getByTestId('compare-a-status')).toHaveAttribute('data-status', 'ready', {
    timeout: 30_000,
  });
  await expect(window.getByTestId('compare-b-status')).toHaveAttribute('data-status', 'ready', {
    timeout: 30_000,
  });
  await expect(window.getByTestId('compare-b')).toContainText('General');
});

test('matches a job offer locally and only proposes showing hidden items', async () => {
  const { window } = ctx;
  await window.getByTestId('variant-tab-offer').click();
  await window
    .getByTestId('offer-text')
    .fill(
      'We need Cypress and Python / pytest, SQL, a COBOL migration background and Kubernetes. Cypress is a must.',
    );
  const term = (name: string) => window.locator(`[data-testid="offer-term"][data-term="${name}"]`);
  // Cypress stays present (also in an experience "Stack" line) even though its skill item is hidden here;
  // COBOL exists only as a hidden skill; Kubernetes is nowhere in the data.
  await expect(term('cypress')).toHaveAttribute('data-status', 'present');
  await expect(term('cobol')).toHaveAttribute('data-status', 'hidden');
  await expect(term('kubernetes')).toHaveAttribute('data-status', 'missing');
  await expect(term('sql')).toHaveAttribute('data-status', 'present');

  await window.getByTestId('offer-show-skills-hidden-skill').click();
  await expect(term('cobol')).toHaveAttribute('data-status', 'present');
  await waitForSaved(window);
  const second = ctx.readProject().variants.find((v) => v.id === secondId);
  expect(second?.sections?.skills?.items).toEqual({ cypress: false, 'hidden-skill': true });
});

test('edits file metadata before exporting, and the PDF and DOCX carry exactly those values', async () => {
  const { window } = ctx;
  await window.getByTestId('nav-export').click();
  await expect(window.getByTestId('export-variant')).toHaveValue(secondId);
  await window.getByTestId('export-locale').selectOption('en');
  await expect(window.getByTestId('meta-status')).toHaveAttribute('data-warnings', '0');
  await openMetadata(window);

  await window.getByTestId('meta-title').fill('{nombre} – {puesto_objetivo} – CV');
  await expect(window.getByTestId('meta-final-title')).toHaveText('Ana Lucía Ejemplo Núñez – QA Lead – CV');
  await window.getByTestId('meta-keywords').fill('QA Lead, Cypress, , Playwright');
  await expect(window.getByTestId('meta-final-keywords')).toHaveText('QA Lead, Cypress, Playwright');
  await window.getByTestId('meta-subject').fill('x'.repeat(170));
  await expect(window.getByTestId('meta-warning-subject')).toBeVisible();
  await window.getByTestId('meta-reset-subject').click();
  await expect(window.getByTestId('meta-warning-subject')).toHaveCount(0);

  // A new custom property, written only to PDF; GitHub only to DOCX.
  await window.getByTestId('prop-add').click();
  const rows = window.locator('[data-testid^="prop-row-"]');
  const last = (await rows.count()) - 1;
  await window.getByTestId(`prop-key-${String(last)}`).fill('Disponibilidad');
  await window.getByTestId(`prop-value-${String(last)}`).fill('Inmediata');
  await window.getByTestId(`prop-docx-${String(last)}`).uncheck();
  await window.getByTestId('prop-pdf-1').uncheck(); // GitHub
  await window.getByTestId('meta-omit-generator').check();
  await expect(window.getByTestId('meta-privacy-notice')).toContainText('Disponibilidad');
  await waitForSaved(window);

  const pdfName = await exportCurrent(window, 'pdf');
  expect(pdfName).toBe('CV_Ana_Lucia_Ejemplo_Nunez_Remote_QA_Lead_en.pdf');
  const pdfBytes = new Uint8Array(readFileSync(join(exportDir, pdfName)));
  const pdf = await readPdfMetadata(pdfBytes);
  expect(pdf.title).toBe('Ana Lucía Ejemplo Núñez – QA Lead – CV');
  expect(pdf.keywords).toBe('QA Lead, Cypress, Playwright');
  expect(pdf.creator).toBe('');
  expect(pdf.producer).toBe('');
  expect(pdf.customProperties).toEqual([
    { key: 'LinkedIn', value: 'https://www.example.com/in/ana-ejemplo' },
    { key: 'Location', value: 'Cusco, Peru' },
    { key: 'Disponibilidad', value: 'Inmediata' },
  ]);
  const text = await pdfText(pdfBytes);
  expect(text).not.toContain('LANGUAGES'); // hidden in this variant
  expect(text).toContain('COBOL'); // shown from the offer match

  const docxName = await exportCurrent(window, 'docx');
  const docx = await readDocxMetadata(new Uint8Array(readFileSync(join(exportDir, docxName))));
  expect(docx.title).toBe('Ana Lucía Ejemplo Núñez – QA Lead – CV');
  expect(docx.application).toBe('');
  expect(docx.customProperties.map((p) => p.key)).toEqual(['LinkedIn', 'GitHub', 'Location']);

  // Reading back what was saved in the project: the edits belong to this variant and language.
  const second = ctx.readProject().variants.find((v) => v.id === secondId);
  expect(second?.metadata).toMatchObject({
    title: { en: '{nombre} – {puesto_objetivo} – CV' },
    keywords: { en: ['QA Lead', 'Cypress', 'Playwright'] },
    omitGenerator: true,
  });
  expect(ctx.readProject().variants[0]?.metadata).toBeUndefined();
});

test('shows what the parser sees and the ATS checks for the generated PDF', async () => {
  const { window } = ctx;
  await window.getByTestId('export-tab-parser').click();
  await expect(window.getByTestId('parser-text').first()).toContainText('Ana Lucía Ejemplo Núñez', {
    timeout: 30_000,
  });
  await window.getByTestId('export-tab-ats').click();
  await expect(window.getByTestId('ats-readingOrder')).toHaveAttribute('data-severity', 'ok', {
    timeout: 30_000,
  });
  await expect(window.getByTestId('ats-fontsEmbedded')).toHaveAttribute('data-severity', 'ok');
  await expect(window.getByTestId('ats-dateFormats')).toHaveAttribute('data-severity', 'warning');
  await expect(window.getByTestId('ats-hiddenText')).toHaveAttribute('data-severity', 'ok');
});

test('inspects any exported file', async () => {
  const { window } = ctx;
  const pdfName = readdirSync(exportDir).find((f) => f.endsWith('.pdf'));
  if (!pdfName) throw new Error('no exported PDF');
  await window.getByTestId('export-mode-inspect').click();
  // Through the app's own button (in the interface language), which opens the system's picker.
  const language = (await window.locator('html').getAttribute('lang')) ?? 'en';
  const ui = JSON.parse(
    readFileSync(join(__dirname, `../../src/renderer/src/i18n/locales/${language}.json`), 'utf8'),
  ) as {
    inspect: { choose: string; producer: string; unreadable: string };
    export: { meta: { title: string } };
  };
  const chooser = window.waitForEvent('filechooser');
  await expect(window.getByTestId('inspect-choose')).toHaveText(ui.inspect.choose);
  await window.getByTestId('inspect-choose').click();
  await (await chooser).setFiles(join(exportDir, pdfName));
  const result = window.getByTestId('inspect-result');
  await expect(result).toContainText('Ana Lucía Ejemplo Núñez – QA Lead – CV');
  await expect(result).toContainText('Disponibilidad');
  // The PDF's rows are named in the interface language, like the Word rows.
  await expect(result.locator('tr th, tr td').first()).toHaveText(ui.export.meta.title);
  await expect(result).toContainText(ui.inspect.producer);

  // A damaged file: one sentence in the interface language, not the parser's English (SA-20261223-09).
  const damaged = join(exportDir, 'damaged.pdf');
  writeFileSync(damaged, '%PDF-1.7\nnot really a PDF');
  const again = window.waitForEvent('filechooser');
  await window.getByTestId('inspect-choose').click();
  await (await again).setFiles(damaged);
  await expect(window.locator('.field-error[role="alert"]')).toHaveText(ui.inspect.unreadable);
  rmSync(damaged);
});

test('exports variants × languages × formats in one batch, verifying every file', async () => {
  const { window } = ctx;
  const before = new Set(readdirSync(exportDir));
  await window.getByTestId('export-mode-batch').click();
  await window.getByTestId('batch-locale-es').check();
  // Beside the form: the files that will be written; above the button: one pre-flight row per variant and language.
  await expect(window.getByTestId('batch-plan')).toHaveAttribute('data-count', '8');
  await expect(window.getByTestId('batch-preflight').locator('tbody tr')).toHaveCount(4);
  await expect(window.getByTestId('batch-variant-general')).toBeChecked();
  await expect(window.getByTestId(`batch-variant-${secondId}`)).toBeChecked();
  await expect(window.getByTestId('batch-run')).toContainText('8');
  await window.getByTestId('batch-run').click();
  await confirmDialog(window);

  const results = window.getByTestId('batch-results');
  await expect(results).toHaveAttribute('data-count', '8', { timeout: 120_000 });
  await expect(window.getByTestId('batch-progress')).toHaveAttribute('value', '8');
  await expect(window.locator('[data-testid="batch-result"][data-verified="true"]')).toHaveCount(8);

  const written = readdirSync(exportDir).filter((f) => !before.has(f) || f.includes('_es.'));
  for (const name of [
    'CV_Ana_Lucia_Ejemplo_Nunez_General_es.pdf',
    'CV_Ana_Lucia_Ejemplo_Nunez_General_en.docx',
    'CV_Ana_Lucia_Ejemplo_Nunez_Remote_QA_Lead_es.docx',
  ]) {
    expect(existsSync(join(exportDir, name)), name).toBe(true);
  }
  expect(written.length).toBeGreaterThanOrEqual(4);
  const es = await readPdfMetadata(
    new Uint8Array(readFileSync(join(exportDir, 'CV_Ana_Lucia_Ejemplo_Nunez_General_es.pdf'))),
  );
  expect(es.language).toBe('es');
});

test('"Review properties" in the batch opens that variant and language at step 3 of the single-file tab', async () => {
  const { window } = ctx;
  await window.getByTestId('export-mode-batch').click();
  await window.getByTestId(`batch-edit-${secondId}-es`).click();
  await expect(window.getByTestId('export-mode-single')).toHaveAttribute('aria-selected', 'true');
  await expect(window.getByTestId('export-variant')).toHaveValue(secondId);
  await expect(window.getByTestId('export-locale')).toHaveValue('es');
  await expect(window.getByTestId('meta-toggle')).toHaveAttribute('aria-expanded', 'true');
  await expect(window.getByTestId('meta-title')).toBeInViewport();
  // The tab is remembered when leaving Export and coming back.
  await window.getByTestId('export-mode-inspect').click();
  await window.getByTestId('nav-editor').click();
  await window.getByTestId('nav-export').click();
  await expect(window.getByTestId('export-mode-inspect')).toHaveAttribute('aria-selected', 'true');
  await window.getByTestId('export-mode-single').click();
});

test('the properties step opens by itself only when something needs review, and the batch says which rows', async () => {
  const { window } = ctx;
  const reopenExport = async () => {
    await window.getByTestId('nav-editor').click();
    await window.getByTestId('nav-export').click();
  };
  await window.getByTestId('export-mode-single').click();
  await window.getByTestId('export-variant').selectOption(secondId);
  await window.getByTestId('export-locale').selectOption('en');
  await openMetadata(window);
  await window.getByTestId('meta-subject').fill('x'.repeat(170));
  await expect(window.getByTestId('meta-status')).toHaveAttribute('data-warnings', '1');

  // A fresh visit decides by itself: something to review, so step 3 is open.
  await reopenExport();
  await expect(window.getByTestId('meta-toggle')).toHaveAttribute('aria-expanded', 'true');
  await window.getByTestId('export-mode-batch').click();
  await expect(window.getByTestId(`batch-row-${secondId}-en`)).toHaveAttribute('data-ready', 'false');
  await expect(window.getByTestId('batch-row-general-en')).toHaveAttribute('data-ready', 'true');

  // Fixing the last warning from inside the step does not fold it away.
  await window.getByTestId('export-mode-single').click();
  await window.getByTestId('meta-subject').focus();
  await window.getByTestId('meta-reset-subject').click();
  await expect(window.getByTestId('meta-status')).toHaveAttribute('data-warnings', '0');
  await expect(window.getByTestId('meta-toggle')).toHaveAttribute('aria-expanded', 'true');

  // Nothing left to review: the next visit shows it folded, and the batch row is ready.
  await reopenExport();
  await expect(window.getByTestId('meta-toggle')).toHaveAttribute('aria-expanded', 'false');
  await window.getByTestId('export-mode-batch').click();
  await expect(window.getByTestId(`batch-row-${secondId}-en`)).toHaveAttribute('data-ready', 'true');
  await window.getByTestId('export-mode-single').click();
});

test('a batch can be stopped after the current file, and a second batch meanwhile is refused', async () => {
  const outcome = await ctx.window.evaluate(async () => {
    const api = window.cvApi;
    const loaded = await api.loadProject();
    if (loaded.status !== 'ready') throw new Error('no project');
    const variant = loaded.document.variants[0];
    if (!variant) throw new Error('no variant');
    const jobs = Array.from({ length: 6 }, (_, i) => ({
      variant,
      format: 'pdf' as const,
      fileName: `stop-test-${String(i)}.pdf`,
    }));
    let progressEvents = 0;
    const stop = api.onExportProgress(() => {
      progressEvents++;
      if (progressEvents === 1) void api.cancelExportBatch();
    });
    const first = api.exportBatch({ document: loaded.document, jobs });
    const second = await api.exportBatch({ document: loaded.document, jobs: jobs.slice(0, 1) });
    const result = await first;
    stop();
    return {
      second: second.status,
      status: result.status,
      cancelled: result.status === 'done' ? result.cancelled : null,
      written: result.status === 'done' ? result.results.length : -1,
    };
  });
  expect(outcome.second).toBe('busy');
  expect(outcome).toMatchObject({ status: 'done', cancelled: true });
  expect(outcome.written).toBeGreaterThanOrEqual(1);
  expect(outcome.written).toBeLessThan(6);
  expect(readdirSync(exportDir).filter((f) => f.startsWith('stop-test-')).length).toBe(outcome.written);
});
