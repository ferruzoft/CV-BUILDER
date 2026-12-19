/**
 * PDF post-processing: writes document metadata into the PDF produced by Chromium and reads
 * it back for verification. See docs/adr/0008-pdf-pipeline.md.
 *
 * A FULL rewrite is used (not an incremental update): verified to keep the tagged structure
 * (StructTreeRoot, MarkInfo, Lang, outline) identical, and it removes Chromium's own Info
 * values ("Skia/PDF mNNN", "Chromium") instead of leaving them in an earlier revision.
 */
import { PDFDict, PDFDocument, PDFHexString, PDFName, PDFString } from '@cantoo/pdf-lib';
import { GENERATOR_NAME, propertiesFor } from '../metadata/propose';
import type { ResolvedMetadata } from '../resolver/types';
import { buildXmp } from './xmp';

export { GENERATOR_NAME };

/** Info dictionary keys owned by the PDF spec; custom properties cannot use them. */
export const RESERVED_INFO_KEYS = new Set([
  'title',
  'author',
  'subject',
  'keywords',
  'creator',
  'producer',
  'creationdate',
  'moddate',
  'trapped',
]);

export interface PdfWriteOptions {
  now?: Date;
}

export interface PdfMetadataResult {
  bytes: Uint8Array;
  /** Custom properties that were skipped (reserved or empty key). */
  skippedProperties: string[];
}

// pdf-lib keeps the Info dictionary accessor private.
function infoDict(doc: PDFDocument): PDFDict {
  return (doc as unknown as { getInfoDict(): PDFDict }).getInfoDict();
}

export function cleanKeywords(keywords: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of keywords) {
    const k = raw.replace(/[\s,;]+/g, ' ').trim();
    if (k !== '' && !seen.has(k.toLowerCase())) {
      seen.add(k.toLowerCase());
      out.push(k);
    }
  }
  return out;
}

export async function writePdfMetadata(
  pdf: Uint8Array,
  meta: ResolvedMetadata,
  options: PdfWriteOptions = {},
): Promise<PdfMetadataResult> {
  const doc = await PDFDocument.load(pdf, { updateMetadata: false });
  const now = options.now ?? new Date();
  // Creator/Producer: our name, or nothing at all when the variant omits it (never Chromium/Skia).
  const generator = meta.generator;
  const keywords = cleanKeywords(meta.keywords);

  doc.setTitle(meta.title, { showInWindowTitleBar: true });
  doc.setAuthor(meta.author);
  doc.setSubject(meta.subject);
  // pdf-lib joins with spaces; pass one pre-joined string so Keywords is a clean comma-separated list.
  doc.setKeywords([keywords.join(', ')]);
  if (generator) {
    doc.setCreator(generator);
    doc.setProducer(generator);
  } else {
    infoDict(doc).delete(PDFName.of('Creator'));
    infoDict(doc).delete(PDFName.of('Producer'));
  }
  doc.setCreationDate(now);
  doc.setModificationDate(now);
  if (meta.language) doc.setLanguage(meta.language);

  const info = infoDict(doc);
  const skipped: string[] = [];
  const written: { key: string; value: string }[] = [];
  for (const prop of propertiesFor(meta, 'pdf')) {
    const key = prop.key.trim();
    if (key === '' || RESERVED_INFO_KEYS.has(key.toLowerCase())) {
      skipped.push(prop.key);
      continue;
    }
    info.set(PDFName.of(key), PDFHexString.fromText(prop.value));
    written.push({ key, value: prop.value });
  }

  const xmp = buildXmp({
    title: meta.title,
    author: meta.author,
    subject: meta.subject,
    keywords,
    language: meta.language,
    producer: generator,
    creatorTool: generator,
    createDate: now,
    modifyDate: now,
    customProperties: written,
  });
  const stream = doc.context.stream(new TextEncoder().encode(xmp), { Type: 'Metadata', Subtype: 'XML' });
  doc.catalog.set(PDFName.of('Metadata'), doc.context.register(stream));

  const bytes = await doc.save({ useObjectStreams: false });
  return { bytes, skippedProperties: skipped };
}

// ---------------------------------------------------------------- read back

export interface PdfMetadataRead {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
  creationDate: string | null;
  modificationDate: string | null;
  language: string;
  customProperties: { key: string; value: string }[];
  hasXmp: boolean;
  xmpTitle: string;
  tagged: boolean;
  pageCount: number;
}

function decode(value: unknown): string {
  if (value instanceof PDFHexString || value instanceof PDFString) return value.decodeText();
  if (value instanceof PDFName) return value.decodeText();
  return value === undefined || value === null ? '' : (value as { toString(): string }).toString();
}

const STANDARD_KEYS = new Set([...RESERVED_INFO_KEYS]);

export async function readPdfMetadata(pdf: Uint8Array): Promise<PdfMetadataRead> {
  const doc = await PDFDocument.load(pdf, { updateMetadata: false });
  const info = infoDict(doc);
  const custom: { key: string; value: string }[] = [];
  for (const [name, value] of info.entries()) {
    const key = name.decodeText();
    if (!STANDARD_KEYS.has(key.toLowerCase())) custom.push({ key, value: decode(value) });
  }

  let xmpText = '';
  const metaRef = doc.catalog.get(PDFName.of('Metadata'));
  const stream = metaRef ? doc.context.lookup(metaRef) : undefined;
  if (stream && 'getContents' in (stream as object)) {
    xmpText = new TextDecoder().decode((stream as unknown as { getContents(): Uint8Array }).getContents());
  }
  const xmpTitle = /<dc:title>.*?<rdf:li xml:lang="x-default">([\s\S]*?)<\/rdf:li>/.exec(xmpText)?.[1] ?? '';

  const markInfo = doc.catalog.lookup(PDFName.of('MarkInfo'));
  const marked = markInfo instanceof PDFDict && String(markInfo.get(PDFName.of('Marked'))) === 'true';

  return {
    title: doc.getTitle() ?? '',
    author: doc.getAuthor() ?? '',
    subject: doc.getSubject() ?? '',
    keywords: doc.getKeywords() ?? '',
    creator: doc.getCreator() ?? '',
    producer: doc.getProducer() ?? '',
    creationDate: doc.getCreationDate()?.toISOString() ?? null,
    modificationDate: doc.getModificationDate()?.toISOString() ?? null,
    language: decode(doc.catalog.get(PDFName.of('Lang'))),
    customProperties: custom,
    hasXmp: xmpText.includes('<x:xmpmeta'),
    xmpTitle: xmpTitle
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&'),
    tagged: marked && doc.catalog.get(PDFName.of('StructTreeRoot')) !== undefined,
    pageCount: doc.getPageCount(),
  };
}

// ---------------------------------------------------------------- verify

export interface MetadataMismatch {
  field: string;
  expected: string;
  actual: string;
}

/** Compares what was meant to be written with what is actually in the file. */
export function verifyPdfMetadata(expected: ResolvedMetadata, actual: PdfMetadataRead): MetadataMismatch[] {
  const checks: [string, string, string][] = [
    ['title', expected.title, actual.title],
    ['author', expected.author, actual.author],
    ['subject', expected.subject, actual.subject],
    ['keywords', cleanKeywords(expected.keywords).join(', '), actual.keywords],
    ['language', expected.language, actual.language],
    ['creator', expected.generator, actual.creator],
    ['producer', expected.generator, actual.producer],
    ['xmp:title', expected.title, actual.xmpTitle],
  ];
  for (const prop of propertiesFor(expected, 'pdf')) {
    if (RESERVED_INFO_KEYS.has(prop.key.trim().toLowerCase())) continue;
    const found = actual.customProperties.find((p) => p.key === prop.key.trim());
    checks.push([`custom:${prop.key}`, prop.value, found?.value ?? '']);
  }
  return checks.filter(([, e, a]) => e !== a).map(([field, e, a]) => ({ field, expected: e, actual: a }));
}
