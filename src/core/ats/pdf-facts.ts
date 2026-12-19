/**
 * Facts an ATS cares about, read from a PDF's structure: page count and whether every font used is
 * embedded (FontFile/FontFile2/FontFile3 in its descriptor, also for the descendants of Type0 fonts).
 * Runs in the sandboxed renderer on the preview PDF or on any file the user inspects.
 */
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRef } from '@cantoo/pdf-lib';

export interface PdfStructureFacts {
  pageCount: number;
  fontsEmbedded: boolean | null;
  fonts: { name: string; embedded: boolean }[];
}

function lookupDict(doc: PDFDocument, value: unknown): PDFDict | undefined {
  const v = value instanceof PDFRef ? doc.context.lookup(value) : value;
  return v instanceof PDFDict ? v : undefined;
}

function descriptorEmbedded(doc: PDFDocument, font: PDFDict): boolean {
  const descriptor = lookupDict(doc, font.get(PDFName.of('FontDescriptor')));
  if (descriptor) {
    return ['FontFile', 'FontFile2', 'FontFile3'].some((k) => descriptor.get(PDFName.of(k)) !== undefined);
  }
  const descendants = font.get(PDFName.of('DescendantFonts'));
  const array = descendants instanceof PDFRef ? doc.context.lookup(descendants) : descendants;
  if (array instanceof PDFArray) {
    return array.asArray().every((d) => {
      const child = lookupDict(doc, d);
      return child ? descriptorEmbedded(doc, child) : false;
    });
  }
  // Type3 fonts draw glyphs with PDF operators: nothing to embed.
  return font.get(PDFName.of('Subtype')) === PDFName.of('Type3');
}

export async function readPdfFacts(bytes: Uint8Array): Promise<PdfStructureFacts> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false, ignoreEncryption: true });
  const fonts: { name: string; embedded: boolean }[] = [];
  for (const [, object] of doc.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFDict) || object.get(PDFName.of('Type')) !== PDFName.of('Font')) continue;
    const subtype = object.get(PDFName.of('Subtype'));
    // CIDFontType0/2 are reached through their Type0 parent.
    if (subtype === PDFName.of('CIDFontType0') || subtype === PDFName.of('CIDFontType2')) continue;
    const base = object.get(PDFName.of('BaseFont'));
    fonts.push({
      name: base instanceof PDFName ? base.decodeText() : '',
      embedded: descriptorEmbedded(doc, object),
    });
  }
  return {
    pageCount: doc.getPageCount(),
    fontsEmbedded: fonts.length === 0 ? null : fonts.every((f) => f.embedded),
    fonts,
  };
}
