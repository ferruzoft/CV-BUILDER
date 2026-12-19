/**
 * DOCX package post-processing, read-back and verification (the DOCX counterpart of pdf-metadata.ts).
 *
 * The `docx` library writes most core properties but not `cp:category` or `dc:language`, stamps its
 * own times, and leaves the extended properties empty. We rewrite `docProps/core.xml` and
 * `docProps/app.xml` completely (so nothing else — no system user name, no machine path — travels in
 * them) and declare a metric-compatible fallback for the embedded font (`w:altName`).
 */
import JSZip from 'jszip';
import type { ResolvedMetadata } from '../resolver/types';
import { propertiesFor } from '../metadata/propose';
import { cleanKeywords, type MetadataMismatch } from './pdf-metadata';

const NS = {
  cp: 'http://schemas.openxmlformats.org/package/2006/metadata/core-properties',
  dc: 'http://purl.org/dc/elements/1.1/',
  dcterms: 'http://purl.org/dc/terms/',
  dcmitype: 'http://purl.org/dc/dcmitype/',
  xsi: 'http://www.w3.org/2001/XMLSchema-instance',
  ep: 'http://schemas.openxmlformats.org/officeDocument/2006/extended-properties',
  vt: 'http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes',
};

/** Escapes text for XML 1.0 and drops characters XML cannot contain. */
export function xmlText(text: string): string {
  return text
    .replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function unescapeXml(text: string): string {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

/** W3CDTF without milliseconds, as Word writes it. */
function w3cdtf(date: Date): string {
  return `${date.toISOString().slice(0, 19)}Z`;
}

export function buildCoreXml(meta: ResolvedMetadata, now: Date): string {
  const el = (tag: string, value: string) => `<${tag}>${xmlText(value)}</${tag}>`;
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<cp:coreProperties xmlns:cp="${NS.cp}" xmlns:dc="${NS.dc}" xmlns:dcterms="${NS.dcterms}" xmlns:dcmitype="${NS.dcmitype}" xmlns:xsi="${NS.xsi}">` +
    el('dc:title', meta.title) +
    el('dc:subject', meta.subject) +
    el('dc:creator', meta.author) +
    el('cp:keywords', cleanKeywords(meta.keywords).join(', ')) +
    el('dc:description', meta.description) +
    el('cp:lastModifiedBy', meta.author) +
    el('cp:revision', '1') +
    el('cp:category', meta.category) +
    el('dc:language', meta.language) +
    `<dcterms:created xsi:type="dcterms:W3CDTF">${w3cdtf(now)}</dcterms:created>` +
    `<dcterms:modified xsi:type="dcterms:W3CDTF">${w3cdtf(now)}</dcterms:modified>` +
    `</cp:coreProperties>`
  );
}

/** Extended properties: only the application name, or nothing when the variant omits it. */
export function buildAppXml(generator: string): string {
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Properties xmlns="${NS.ep}" xmlns:vt="${NS.vt}">` +
    (generator ? `<Application>${xmlText(generator)}</Application>` : '') +
    `</Properties>`
  );
}

/** Adds `<w:altName>` (the font Word uses when the embedded one cannot be used) to a font entry. */
export function addFontFallback(fontTable: string, font: string, fallback: string): string {
  const open = new RegExp(`<w:font w:name="${font.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"\\s*>`);
  const match = open.exec(fontTable);
  if (!match) return fontTable;
  const end = fontTable.indexOf('</w:font>', match.index);
  if (fontTable.slice(match.index, end).includes('<w:altName')) return fontTable;
  const at = match.index + match[0].length;
  return `${fontTable.slice(0, at)}<w:altName w:val="${xmlText(fallback)}"/>${fontTable.slice(at)}`;
}

export async function finishDocx(
  packed: Uint8Array,
  meta: ResolvedMetadata,
  options: { now: Date; font?: string; fallbackFont?: string | undefined },
): Promise<Uint8Array> {
  const zip = await JSZip.loadAsync(packed);
  zip.file('docProps/core.xml', buildCoreXml(meta, options.now));
  zip.file('docProps/app.xml', buildAppXml(meta.generator));
  const fontTable = zip.file('word/fontTable.xml');
  if (fontTable && options.font && options.fallbackFont) {
    zip.file(
      'word/fontTable.xml',
      addFontFallback(await fontTable.async('string'), options.font, options.fallbackFont),
    );
  }
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}

// ---------------------------------------------------------------- read back

export interface DocxMetadataRead {
  title: string;
  subject: string;
  author: string;
  keywords: string;
  description: string;
  lastModifiedBy: string;
  category: string;
  language: string;
  application: string;
  created: string;
  modified: string;
  customProperties: { key: string; value: string }[];
  /** Font families with an embedded regular face. */
  embeddedFonts: string[];
  pictures: number;
  picturesWithAltText: number;
}

function element(xml: string, tag: string): string {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`);
  return unescapeXml(re.exec(xml)?.[1] ?? '');
}

async function part(zip: JSZip, name: string): Promise<string> {
  return (await zip.file(name)?.async('string')) ?? '';
}

/** Reads document properties and a few structural facts from any DOCX file. */
export async function readDocxMetadata(bytes: Uint8Array): Promise<DocxMetadataRead> {
  const zip = await JSZip.loadAsync(bytes);
  const core = await part(zip, 'docProps/core.xml');
  const app = await part(zip, 'docProps/app.xml');
  const custom = await part(zip, 'docProps/custom.xml');
  const fonts = await part(zip, 'word/fontTable.xml');
  const document = await part(zip, 'word/document.xml');

  const customProperties = [...custom.matchAll(/<property\b([^>]*)>([\s\S]*?)<\/property>/g)].map((m) => ({
    key: unescapeXml(/\bname="([^"]*)"/.exec(m[1] ?? '')?.[1] ?? ''),
    value: unescapeXml(/<vt:\w+>([\s\S]*?)<\/vt:\w+>/.exec(m[2] ?? '')?.[1] ?? ''),
  }));
  const embeddedFonts = [...fonts.matchAll(/<w:font w:name="([^"]*)"\s*>([\s\S]*?)<\/w:font>/g)]
    .filter((m) => (m[2] ?? '').includes('<w:embedRegular'))
    .map((m) => unescapeXml(m[1] ?? ''));
  const docPrs = [...document.matchAll(/<wp:docPr\b[^>]*>/g)].map((m) => m[0]);

  return {
    title: element(core, 'dc:title'),
    subject: element(core, 'dc:subject'),
    author: element(core, 'dc:creator'),
    keywords: element(core, 'cp:keywords'),
    description: element(core, 'dc:description'),
    lastModifiedBy: element(core, 'cp:lastModifiedBy'),
    category: element(core, 'cp:category'),
    language: element(core, 'dc:language'),
    application: element(app, 'Application'),
    created: element(core, 'dcterms:created'),
    modified: element(core, 'dcterms:modified'),
    customProperties,
    embeddedFonts,
    pictures: docPrs.length,
    picturesWithAltText: docPrs.filter((d) => /\bdescr="[^"]+"/.test(d)).length,
  };
}

// ---------------------------------------------------------------- verify

/** Compares what was meant to be written with what is actually in the file. */
export function verifyDocxMetadata(
  expected: ResolvedMetadata,
  actual: DocxMetadataRead,
  options: { embeddedFont?: string } = {},
): MetadataMismatch[] {
  const checks: [string, string, string][] = [
    ['title', expected.title, actual.title],
    ['subject', expected.subject, actual.subject],
    ['author', expected.author, actual.author],
    ['keywords', cleanKeywords(expected.keywords).join(', '), actual.keywords],
    ['description', expected.description, actual.description],
    ['lastModifiedBy', expected.author, actual.lastModifiedBy],
    ['category', expected.category, actual.category],
    ['language', expected.language, actual.language],
    ['application', expected.generator, actual.application],
  ];
  for (const prop of propertiesFor(expected, 'docx')) {
    const key = prop.key.trim();
    if (key === '') continue;
    checks.push([
      `custom:${key}`,
      prop.value,
      actual.customProperties.find((p) => p.key === key)?.value ?? '',
    ]);
  }
  if (options.embeddedFont) {
    checks.push([
      'font:embedded',
      options.embeddedFont,
      actual.embeddedFonts.includes(options.embeddedFont) ? options.embeddedFont : '',
    ]);
  }
  checks.push(['pictures:altText', String(actual.pictures), String(actual.picturesWithAltText)]);
  return checks.filter(([, e, a]) => e !== a).map(([field, e, a]) => ({ field, expected: e, actual: a }));
}
