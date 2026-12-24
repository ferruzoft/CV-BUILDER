import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PDFDocument } from '@cantoo/pdf-lib';
import type * as PdfJs from 'pdfjs-dist';
import { expect, test, type Page } from '@playwright/test';
import JSZip from 'jszip';
import { readDocxMetadata } from '../../src/core/export/docx-metadata';
import { readPdfMetadata } from '../../src/core/export/pdf-metadata';
import {
  confirmDialog,
  JSON_RESUME_FIXTURE_PATH,
  launchApp,
  launchWithFixtureProject,
  openMetadata,
  ROOT,
  type LaunchedApp,
} from './helpers/launch';

/** Text of a PDF in content order, as a parser (or ATS) would read it. */
async function pdfText(bytes: Uint8Array): Promise<string> {
  const pdfjs = (await import(
    pathToFileURL(join(ROOT, 'node_modules/pdfjs-dist/legacy/build/pdf.mjs')).href
  )) as typeof PdfJs;
  const task = pdfjs.getDocument({ data: bytes.slice() });
  const doc = await task.promise;
  let text = '';
  for (let n = 1; n <= doc.numPages; n++) {
    const content = await (await doc.getPage(n)).getTextContent();
    for (const item of content.items) if ('str' in item) text += item.str + (item.hasEOL ? '\n' : '');
  }
  await task.destroy();
  return text;
}

async function exportAs(window: Page, options: { format: string; locale?: string; pageSize?: string }) {
  await window.getByTestId('nav-export').click();
  if (options.locale) await window.getByTestId('export-locale').selectOption(options.locale);
  if (options.pageSize) await window.getByTestId('export-page-size').selectOption(options.pageSize);
  await window.getByTestId(`export-format-${options.format}`).check();
  const fileName = (await window.getByTestId('export-filename').textContent()) ?? '';
  await window.getByTestId('export-run').click();
  await confirmDialog(window);
  const result = window.getByTestId('export-result');
  await expect(result).toHaveAttribute('data-status', 'saved', { timeout: 30_000 });
  return { fileName, verified: await result.getAttribute('data-verified') };
}

let exportDir: string;
let ctx: LaunchedApp;

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  exportDir = mkdtempSync(join(tmpdir(), 'cv-builder-export-'));
  ctx = await launchWithFixtureProject({ exportDir });
});

test.afterAll(async () => {
  await ctx.dispose();
  rmSync(exportDir, { recursive: true, force: true });
});

test('the editor shows a live paginated preview that follows edits', async () => {
  const { window } = ctx;
  await expect(window.getByTestId('preview-status')).toHaveAttribute('data-status', 'ready', {
    timeout: 30_000,
  });
  const pages = window.getByTestId('preview-pages');
  await expect(pages.locator('canvas')).toHaveCount(Number(await pages.getAttribute('data-page-count')));
  expect(Number(await pages.getAttribute('data-page-count'))).toBeGreaterThanOrEqual(1);

  // Hiding most sections shrinks the CV to one page.
  for (const id of ['experience', 'earlier-experience', 'education', 'certifications']) {
    await window.getByTestId(`tree-${id}`).locator('xpath=..').locator('input[type="checkbox"]').uncheck();
  }
  await expect(pages).toHaveAttribute('data-page-count', '1', { timeout: 30_000 });
  for (const id of ['experience', 'earlier-experience', 'education', 'certifications']) {
    await window.getByTestId(`tree-${id}`).locator('xpath=..').locator('input[type="checkbox"]').check();
  }
  await expect(pages).not.toHaveAttribute('data-page-count', '1', { timeout: 30_000 });
});

test('exports a tagged PDF (en, Letter) with verified metadata and correct reading order', async () => {
  const { fileName, verified } = await exportAs(ctx.window, {
    format: 'pdf',
    locale: 'en',
    pageSize: 'Letter',
  });
  expect(fileName).toBe('CV_Ana_Lucia_Ejemplo_Nunez_General_en.pdf');
  expect(verified).toBe('true');

  const bytes = new Uint8Array(readFileSync(join(exportDir, fileName)));
  const meta = await readPdfMetadata(bytes);
  expect(meta).toMatchObject({
    title: 'Ana Lucía Ejemplo Núñez – Senior QA Engineer | Test Automation – CV',
    author: 'Ana Lucía Ejemplo Núñez',
    subject: 'Resume / CV – Senior QA and Test Automation Engineer',
    language: 'en',
    creator: 'CV Builder',
    producer: 'CV Builder',
    hasXmp: true,
    tagged: true,
  });
  expect(meta.keywords).toBe(
    'Senior QA, Test Automation, Cypress, Selenium, API testing, Python, pytest, CI/CD, Scrum, ISTQB, Cusco Peru, remote',
  );
  expect(meta.customProperties).toEqual([
    { key: 'LinkedIn', value: 'https://www.example.com/in/ana-ejemplo' },
    { key: 'GitHub', value: 'https://example.org/ana-ejemplo' },
    { key: 'Location', value: 'Cusco, Peru' },
  ]);
  expect(Buffer.from(bytes).toString('latin1')).not.toMatch(/Skia\/PDF|Chromium/);

  const page = (await PDFDocument.load(bytes)).getPage(0).getSize();
  expect(page).toEqual({ width: 612, height: 792 });

  const text = await pdfText(bytes);
  expect(text).toContain('Ana Lucía Ejemplo Núñez');
  expect(text).toContain('CORE COMPETENCIES');
  expect(text).toContain('Expert: Cypress · Python / pytest');
  // Reading order: each job's bullets come right after it, before the next job.
  expect(text.indexOf('Designed the regression strategy')).toBeLessThan(text.indexOf('Contoso Retail'));
  expect(text.indexOf('Contoso Retail')).toBeLessThan(text.indexOf('Automated checkout and returns'));
  expect(text).not.toMatch(/[★☆]/);
});

test('exports the Spanish CV on A4 with Spanish metadata and dates', async () => {
  const { fileName, verified } = await exportAs(ctx.window, { format: 'pdf', locale: 'es', pageSize: 'A4' });
  expect(verified).toBe('true');
  const bytes = new Uint8Array(readFileSync(join(exportDir, fileName)));
  const meta = await readPdfMetadata(bytes);
  expect(meta.language).toBe('es');
  expect(meta.title).toBe('Ana Lucía Ejemplo Núñez – Senior QA Engineer | Automatización de pruebas – CV');
  const page = (await PDFDocument.load(bytes)).getPage(0).getSize();
  expect(Math.round(page.width)).toBe(595);
  expect(Math.round(page.height)).toBe(842);
  const text = await pdfText(bytes);
  expect(text).toContain('EXPERIENCIA PROFESIONAL');
  expect(text).toContain('COMPETENCIAS CLAVE');
  expect(text).toContain('mar 2024 – actualidad');
  expect(text).toContain('Experto:');
});

test('exports a Word document (theme A, es, A4) with metadata, the embedded font and star pictures', async () => {
  const { window } = ctx;
  await window.getByTestId('nav-export').click();
  await window.getByTestId('export-theme').selectOption('navy-executive');
  await window.getByTestId('export-format-docx').check();
  // The panel shows what will be written, including the DOCX-only properties.
  await window.getByTestId('export-locale').selectOption('es');
  await openMetadata(window);
  await expect(window.getByTestId('meta-final-category')).toBeVisible();
  await expect(window.getByTestId('export-metadata')).toContainText('Currículum vítae');
  const { fileName, verified } = await exportAs(window, { format: 'docx', locale: 'es', pageSize: 'A4' });
  expect(fileName).toBe('CV_Ana_Lucia_Ejemplo_Nunez_General_es.docx');
  expect(verified).toBe('true');
  await window.getByTestId('export-result').locator('summary').last().click();
  await expect(window.getByTestId('export-readback-docx')).toContainText('Arimo');

  const bytes = new Uint8Array(readFileSync(join(exportDir, fileName)));
  const meta = await readDocxMetadata(bytes);
  expect(meta).toMatchObject({
    title: 'Ana Lucía Ejemplo Núñez – Senior QA Engineer | Automatización de pruebas – CV',
    author: 'Ana Lucía Ejemplo Núñez',
    lastModifiedBy: 'Ana Lucía Ejemplo Núñez',
    category: 'Currículum vítae',
    language: 'es',
    application: 'CV Builder',
    embeddedFonts: ['Arimo'],
  });
  expect(meta.customProperties).toEqual([
    { key: 'LinkedIn', value: 'https://www.example.com/in/ana-ejemplo' },
    { key: 'GitHub', value: 'https://example.org/ana-ejemplo' },
    { key: 'Location', value: 'Cusco, Perú' }, // localized value
  ]);
  expect(meta.pictures).toBeGreaterThan(5);
  expect(meta.picturesWithAltText).toBe(meta.pictures);

  const zip = await JSZip.loadAsync(bytes);
  const xml = (await zip.file('word/document.xml')?.async('string')) ?? '';
  expect(xml).toContain('descr="5 de 5 estrellas"');
  expect(xml).toMatch(/<w:pgSz w:w="11906" w:h="16838"/);
  const text = [...xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join(' ');
  expect(text).toContain('Northwind Logistics');
  expect(text).toContain('mar 2024 – actualidad');
  expect(text).not.toMatch(/[★☆]/);

  await window.getByTestId('export-theme').selectOption('minimal-ats');
});

test('exports HTML, Markdown, ATS text and JSON Resume from the same data', async () => {
  const html = await exportAs(ctx.window, { format: 'html', locale: 'en' });
  const htmlText = readFileSync(join(exportDir, html.fileName), 'utf8');
  expect(htmlText).toContain('<html lang="en">');
  expect(htmlText).toContain('data:font/ttf;base64,'); // self-contained
  expect(htmlText).not.toContain('app://');
  // A theme's stylesheet cannot make the file fetch anything when it is opened (ADR 0021).
  expect(htmlText).toContain(
    '<meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;;',
  );

  const md = await exportAs(ctx.window, { format: 'md' });
  expect(readFileSync(join(exportDir, md.fileName), 'utf8')).toContain(
    '### Northwind Logistics — Senior QA Engineer',
  );

  const txt = await exportAs(ctx.window, { format: 'txt' });
  const plain = readFileSync(join(exportDir, txt.fileName), 'utf8');
  expect(plain).toContain('PROFESSIONAL EXPERIENCE');
  expect(plain).not.toMatch(/[★•]/);

  const jr = await exportAs(ctx.window, { format: 'jsonresume' });
  const resume = JSON.parse(readFileSync(join(exportDir, jr.fileName), 'utf8')) as {
    basics: { name: string };
  };
  expect(resume.basics.name).toBe('Ana Lucía Ejemplo Núñez');
});

test('imports a JSON Resume file into the editor', async () => {
  const other = await launchApp({ seed: JSON_RESUME_FIXTURE_PATH });
  try {
    await other.window.getByTestId('welcome-import-candidate').click();
    await expect(other.window.locator('[id="f__profile__-__name__-"]')).toHaveValue('Rui Exemplo Fictício');
    const saved = other.readProject();
    expect(saved.sections.find((s) => s.id === 'experience')?.items).toHaveLength(2);
  } finally {
    await other.dispose();
  }
});
