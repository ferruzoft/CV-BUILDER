import { PDFDocument } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import {
  cleanKeywords,
  readPdfMetadata,
  verifyPdfMetadata,
  writePdfMetadata,
} from '@core/export/pdf-metadata';
import { buildXmp } from '@core/export/xmp';
import type { ResolvedMetadata } from '@core/resolver/types';

async function blankPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.addPage([612, 792]);
  doc.addPage([612, 792]);
  doc.setProducer('Skia/PDF m156');
  doc.setCreator('Chromium');
  return doc.save();
}

const meta: ResolvedMetadata = {
  title: 'Ana Lucía Ejemplo Núñez – Senior QA | Automatización – CV',
  subject: 'Currículum / CV – QA',
  author: 'Ana Lucía Ejemplo Núñez',
  keywords: ['QA Lead', 'Playwright', 'pruebas de API', 'CI/CD', ' QA Lead ', 'a, b'],
  description: 'Descripción',
  category: 'Currículum vítae',
  language: 'es',
  generator: 'CV Builder',
  customProperties: [
    { key: 'LinkedIn', value: 'https://example.com/in/ana', formats: ['pdf', 'docx'] },
    { key: 'Puesto objetivo', value: 'QA Lead – remoto', formats: ['pdf'] },
    { key: 'Title', value: 'must be skipped (reserved)', formats: ['pdf', 'docx'] },
    { key: 'Only in Word', value: 'x', formats: ['docx'] },
  ],
};

describe('writePdfMetadata + readPdfMetadata', () => {
  it('writes only the properties meant for PDF', async () => {
    const read = await readPdfMetadata((await writePdfMetadata(await blankPdf(), meta)).bytes);
    expect(read.customProperties.map((p) => p.key)).toEqual(['LinkedIn', 'Puesto objetivo']);
  });

  it('omits Creator, Producer and the XMP tool when the variant asks for it (privacy)', async () => {
    const { bytes } = await writePdfMetadata(await blankPdf(), { ...meta, generator: '' });
    const read = await readPdfMetadata(bytes);
    expect([read.creator, read.producer]).toEqual(['', '']);
    const raw = Buffer.from(bytes).toString('latin1');
    expect(raw).not.toMatch(/CreatorTool|pdf:Producer|pdf-lib/);
    expect(verifyPdfMetadata({ ...meta, generator: '' }, read)).toEqual([]);
  });

  it('writes Info, language, XMP and custom properties that read back exactly', async () => {
    const now = new Date('2026-12-18T12:00:00Z');
    const { bytes, skippedProperties } = await writePdfMetadata(await blankPdf(), meta, { now });
    const read = await readPdfMetadata(bytes);

    expect(skippedProperties).toEqual(['Title']);
    expect(read.title).toBe(meta.title);
    expect(read.author).toBe(meta.author);
    expect(read.subject).toBe(meta.subject);
    expect(read.keywords).toBe('QA Lead, Playwright, pruebas de API, CI/CD, a b');
    expect(read.language).toBe('es');
    expect(read.creator).toBe('CV Builder');
    expect(read.producer).toBe('CV Builder');
    expect(read.creationDate).toBe(now.toISOString());
    expect(read.customProperties).toEqual([
      { key: 'LinkedIn', value: 'https://example.com/in/ana' },
      { key: 'Puesto objetivo', value: 'QA Lead – remoto' },
    ]);
    expect(read.hasXmp).toBe(true);
    expect(read.xmpTitle).toBe(meta.title);
    expect(read.pageCount).toBe(2);
    expect(verifyPdfMetadata(meta, read)).toEqual([]);
  });

  it('removes the generator fingerprint written by Chromium', async () => {
    const { bytes } = await writePdfMetadata(await blankPdf(), meta);
    const text = Buffer.from(bytes).toString('latin1');
    expect(text).not.toContain('Skia/PDF');
    expect(text).not.toContain('Chromium');
  });

  it('verification reports every field that differs', async () => {
    const { bytes } = await writePdfMetadata(await blankPdf(), meta);
    const read = await readPdfMetadata(bytes);
    const mismatches = verifyPdfMetadata(
      { ...meta, title: 'Other', customProperties: [{ key: 'GitHub', value: 'x', formats: ['pdf'] }] },
      read,
    );
    expect(mismatches.map((m) => m.field)).toEqual(['title', 'xmp:title', 'custom:GitHub']);
  });
});

describe('cleanKeywords', () => {
  it('trims, removes separators inside keywords and de-duplicates case-insensitively', () => {
    expect(cleanKeywords([' QA ', 'qa', 'CI/CD', 'a,b;c', ''])).toEqual(['QA', 'CI/CD', 'a b c']);
  });
});

describe('buildXmp', () => {
  it('escapes XML and keeps arbitrary custom keys as name/value pairs', () => {
    const xmp = buildXmp({
      title: 'A & B <C>',
      author: 'Ana',
      subject: 'S',
      keywords: ['x', 'y'],
      language: 'es',
      producer: 'CV Builder',
      creatorTool: 'CV Builder',
      createDate: new Date('2026-01-01T00:00:00Z'),
      modifyDate: new Date('2026-01-01T00:00:00Z'),
      customProperties: [{ key: 'Puesto objetivo', value: 'QA "Lead"' }],
    });
    expect(xmp).toContain('<rdf:li xml:lang="x-default">A &amp; B &lt;C&gt;</rdf:li>');
    expect(xmp).toContain('<pdf:Keywords>x, y</pdf:Keywords>');
    expect(xmp).toContain('<cvb:name>Puesto objetivo</cvb:name><cvb:value>QA &quot;Lead&quot;</cvb:value>');
    expect(xmp).toContain('<xmp:CreateDate>2026-01-01T00:00:00Z</xmp:CreateDate>');
    expect(xmp.endsWith('<?xpacket end="w"?>')).toBe(true);
  });
});
