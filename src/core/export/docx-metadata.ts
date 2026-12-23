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

/**
 * Largest part read from a DOCX (unpacked). A CV's document.xml is a few hundred KB; a small zip can claim gigabytes
 * (SA-20261223-06).
 */
export const MAX_DOCX_PART_BYTES = 5 * 1024 * 1024;

/**
 * Every `<tag …>inner</tag>` in `xml`, scanning forward only: an opening tag with no closing one ends the search, so
 * thousands of unclosed tags cost one pass, not one pass each (SA-20261223-06).
 */
function elements(xml: string, open: string, close: string): { attributes: string; inner: string }[] {
  const found: { attributes: string; inner: string }[] = [];
  let from = 0;
  for (;;) {
    const at = xml.indexOf(open, from);
    if (at === -1) return found;
    const after = xml[at + open.length];
    const end = xml.indexOf('>', at + open.length);
    if (end === -1) return found;
    if (
      after !== '>' &&
      after !== ' ' &&
      after !== '\t' &&
      after !== '\n' &&
      after !== '\r' &&
      after !== '/'
    ) {
      from = at + open.length; // a longer name that starts the same way (`<dc:titles`)
      continue;
    }
    const attributes = xml.slice(at + open.length, end);
    if (attributes.endsWith('/')) {
      found.push({ attributes: attributes.slice(0, -1), inner: '' });
      from = end + 1;
      continue;
    }
    const closing = xml.indexOf(close, end + 1);
    if (closing === -1) return found;
    found.push({ attributes, inner: xml.slice(end + 1, closing) });
    from = closing + close.length;
  }
}

function element(xml: string, tag: string): string {
  return unescapeXml(elements(xml, `<${tag}`, `</${tag}>`)[0]?.inner ?? '');
}

function attribute(attributes: string, name: string): string {
  return unescapeXml(new RegExp(`\\b${name}="([^"]*)"`).exec(attributes)?.[1] ?? '');
}

/** JSZip's streaming reader: in Node and the browser alike, but missing from its type definitions. */
interface ZipStream {
  on(event: 'data', listener: (chunk: Uint8Array) => void): ZipStream;
  on(event: 'error', listener: (error: Error) => void): ZipStream;
  on(event: 'end', listener: () => void): ZipStream;
  pause(): ZipStream;
  resume(): ZipStream;
}

/** A part as text, refusing to unpack more than {@link MAX_DOCX_PART_BYTES}; '' when the part is absent. */
function part(zip: JSZip, name: string): Promise<string> {
  const file = zip.file(name);
  if (!file) return Promise.resolve('');
  return new Promise((resolve, reject) => {
    const chunks: Uint8Array[] = [];
    let size = 0;
    let done = false;
    const stream = (file as unknown as { internalStream(type: 'uint8array'): ZipStream }).internalStream(
      'uint8array',
    );
    stream
      .on('data', (chunk: Uint8Array) => {
        if (done) return;
        size += chunk.length;
        if (size > MAX_DOCX_PART_BYTES) {
          done = true;
          stream.pause();
          reject(new Error(`${name} is too large to inspect.`));
          return;
        }
        chunks.push(chunk);
      })
      .on('error', (error: Error) => {
        if (!done) reject(error);
        done = true;
      })
      .on('end', () => {
        if (done) return;
        done = true;
        const all = new Uint8Array(size);
        let offset = 0;
        for (const chunk of chunks) {
          all.set(chunk, offset);
          offset += chunk.length;
        }
        resolve(new TextDecoder().decode(all));
      })
      .resume();
  });
}

/** The attributes of every `<wp:docPr …>` (a picture), one forward pass. */
function docPrAttributes(document: string): string[] {
  const found: string[] = [];
  let from = 0;
  for (;;) {
    const at = document.indexOf('<wp:docPr', from);
    if (at === -1) return found;
    const end = document.indexOf('>', at);
    if (end === -1) return found;
    found.push(document.slice(at + '<wp:docPr'.length, end));
    from = end + 1;
  }
}

/** Reads document properties and a few structural facts from any DOCX file. */
export async function readDocxMetadata(bytes: Uint8Array): Promise<DocxMetadataRead> {
  const zip = await JSZip.loadAsync(bytes);
  const core = await part(zip, 'docProps/core.xml');
  const app = await part(zip, 'docProps/app.xml');
  const custom = await part(zip, 'docProps/custom.xml');
  const fonts = await part(zip, 'word/fontTable.xml');
  const document = await part(zip, 'word/document.xml');

  const customProperties = elements(custom, '<property', '</property>').map((p) => {
    const value = /^\s*<vt:(\w+)>/.exec(p.inner);
    const type = value?.[1];
    const close = type === undefined ? -1 : p.inner.indexOf(`</vt:${type}>`);
    return {
      key: attribute(p.attributes, 'name'),
      value: value && close !== -1 ? unescapeXml(p.inner.slice(value[0].length, close)) : '',
    };
  });
  const embeddedFonts = elements(fonts, '<w:font', '</w:font>')
    .filter((f) => f.inner.includes('<w:embedRegular'))
    .map((f) => attribute(f.attributes, 'w:name'));
  const docPrs = docPrAttributes(document);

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
    picturesWithAltText: docPrs.filter((d) => attribute(d, 'descr') !== '').length,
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
