/**
 * Reads what CV Builder needs to know about a font file before accepting it (backlog item 7, ADR 0022):
 * names, style, embedding permission, line metrics and character coverage. Only the sfnt tables involved
 * are read (`name`, `OS/2`, `head`, `hhea`, `cmap`); nothing is rendered. Pure TypeScript.
 */

export class FontFileError extends Error {}

/** What the font's licence allows, from the OS/2 `fsType` flags. */
export type Embedding = 'installable' | 'editable' | 'previewPrint' | 'restricted' | 'bitmapOnly';

export interface FontFileInfo {
  /** `truetype` (glyf outlines, what Word embeds) or `cff` (PostScript outlines). */
  outlines: 'truetype' | 'cff';
  /** Typographic family (name ID 16), else the family (name ID 1). */
  family: string;
  /** Typographic subfamily (name ID 17), else the subfamily (name ID 2). */
  subfamily: string;
  weight: number;
  italic: boolean;
  bold: boolean;
  embedding: Embedding;
  /** From the OS/2 family class: serif classes 1–7, everything else sans-serif (the CSS fallback). */
  category: 'serif' | 'sans-serif';
  /** The licence description the font carries (name ID 13), shortened; '' when absent. */
  license: string;
  /** (ascender − descender + line gap) / units per em, from `hhea`: what `lineRatio` means in fonts.ts. */
  lineRatio: number;
  /** The characters of `text` the font has no glyph for. */
  missing: (text: string) => string[];
}

/** Characters a CV in English, Spanish or Portuguese needs (besides ASCII letters and digits). */
export const REQUIRED_CHARACTERS = 'áéíóúÁÉÍÓÚñÑüÜçÇãõÃÕâêôÂÊÔàÀ' + '.,;:¡!¿?()[]/@&%+-–—•·“”‘’"\'…€$#';

function view(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

interface Tables {
  data: DataView;
  table: (tag: string) => { offset: number; length: number } | undefined;
}

function readTables(bytes: Uint8Array): Tables {
  if (bytes.byteLength < 12) throw new FontFileError('Not a font file.');
  const data = view(bytes);
  const tag = String.fromCharCode(...bytes.subarray(0, 4));
  if (tag === 'ttcf')
    throw new FontFileError('Font collections (.ttc) are not supported: use a single .ttf file.');
  if (tag === 'wOFF' || tag === 'wOF2')
    throw new FontFileError('Web fonts (.woff) are not supported: use a .ttf file.');
  const version = data.getUint32(0);
  if (version !== 0x00010000 && tag !== 'true' && tag !== 'OTTO') throw new FontFileError('Not a font file.');
  const count = data.getUint16(4);
  if (12 + count * 16 > bytes.byteLength) throw new FontFileError('The font file is damaged.');
  const tables = new Map<string, { offset: number; length: number }>();
  for (let i = 0; i < count; i++) {
    const record = 12 + i * 16;
    const name = String.fromCharCode(...bytes.subarray(record, record + 4));
    const offset = data.getUint32(record + 8);
    const length = data.getUint32(record + 12);
    if (offset + length > bytes.byteLength) throw new FontFileError(`The font's ${name} table is damaged.`);
    tables.set(name, { offset, length });
  }
  return { data, table: (t) => tables.get(t) };
}

function utf16be(data: DataView, offset: number, length: number): string {
  let out = '';
  for (let i = 0; i + 1 < length; i += 2) out += String.fromCharCode(data.getUint16(offset + i));
  return out;
}

/** A name record, preferring Windows English, then any Windows, then Mac Roman. */
function nameOf(t: Tables, id: number): string | undefined {
  const table = t.table('name');
  if (!table) return undefined;
  const { data } = t;
  const count = data.getUint16(table.offset + 2);
  const strings = table.offset + data.getUint16(table.offset + 4);
  let best: { score: number; value: string } | undefined;
  for (let i = 0; i < count; i++) {
    const r = table.offset + 6 + i * 12;
    if (data.getUint16(r + 6) !== id) continue;
    const platform = data.getUint16(r);
    const encoding = data.getUint16(r + 2);
    const language = data.getUint16(r + 4);
    const length = data.getUint16(r + 8);
    const offset = strings + data.getUint16(r + 10);
    let value: string | undefined;
    let score = 0;
    if (platform === 3 && (encoding === 1 || encoding === 10)) {
      value = utf16be(data, offset, length);
      score = language === 0x409 ? 3 : 2;
    } else if (platform === 0) {
      value = utf16be(data, offset, length);
      score = 2;
    } else if (platform === 1 && encoding === 0) {
      value = String.fromCharCode(...new Uint8Array(data.buffer, data.byteOffset + offset, length));
      score = 1;
    }
    if (value !== undefined && (!best || score > best.score)) best = { score, value: value.trim() };
  }
  return best?.value;
}

function embeddingOf(fsType: number): Embedding {
  if (fsType & 0x0200) return 'bitmapOnly';
  const bits = fsType & 0x000f;
  // If several bits are set, the least restrictive applies.
  if (bits === 0) return 'installable';
  if (bits & 0x0008) return 'editable';
  if (bits & 0x0004) return 'previewPrint';
  return 'restricted';
}

/** A lookup over the best Unicode cmap subtable (format 12 or 4). */
function cmapLookup(t: Tables): (codePoint: number) => boolean {
  const table = t.table('cmap');
  if (!table) throw new FontFileError('The font has no character map.');
  const { data } = t;
  const count = data.getUint16(table.offset + 2);
  let format4: number | undefined;
  let format12: number | undefined;
  for (let i = 0; i < count; i++) {
    const r = table.offset + 4 + i * 8;
    const platform = data.getUint16(r);
    const encoding = data.getUint16(r + 2);
    const sub = table.offset + data.getUint32(r + 4);
    const unicode = platform === 0 || (platform === 3 && (encoding === 1 || encoding === 10));
    if (!unicode) continue;
    const format = data.getUint16(sub);
    if (format === 12) format12 ??= sub;
    if (format === 4) format4 ??= sub;
  }
  if (format12 !== undefined) {
    const sub = format12;
    const groups = data.getUint32(sub + 12);
    return (cp) => {
      for (let g = 0; g < groups; g++) {
        const at = sub + 16 + g * 12;
        if (cp >= data.getUint32(at) && cp <= data.getUint32(at + 4))
          return data.getUint32(at + 8) + (cp - data.getUint32(at)) !== 0;
      }
      return false;
    };
  }
  if (format4 !== undefined) {
    const sub = format4;
    const segments = data.getUint16(sub + 6) / 2;
    const ends = sub + 14;
    const starts = ends + segments * 2 + 2;
    const deltas = starts + segments * 2;
    const rangeOffsets = deltas + segments * 2;
    return (cp) => {
      if (cp > 0xffff) return false;
      for (let s = 0; s < segments; s++) {
        if (cp > data.getUint16(ends + s * 2)) continue;
        const start = data.getUint16(starts + s * 2);
        if (cp < start) return false;
        const rangeOffset = data.getUint16(rangeOffsets + s * 2);
        if (rangeOffset === 0) return ((cp + data.getInt16(deltas + s * 2)) & 0xffff) !== 0;
        const glyphAt = rangeOffsets + s * 2 + rangeOffset + (cp - start) * 2;
        const glyph = data.getUint16(glyphAt);
        return glyph !== 0;
      }
      return false;
    };
  }
  throw new FontFileError('The font has no Unicode character map.');
}

export function readFontFile(bytes: Uint8Array): FontFileInfo {
  const t = readTables(bytes);
  const { data } = t;
  const outlines = t.table('glyf') ? 'truetype' : t.table('CFF ') || t.table('CFF2') ? 'cff' : undefined;
  if (!outlines) throw new FontFileError('The font has no outlines.');
  const head = t.table('head');
  const hhea = t.table('hhea');
  const os2 = t.table('OS/2');
  if (!head || !hhea || !os2) throw new FontFileError('The font is missing required tables.');
  const unitsPerEm = data.getUint16(head.offset + 18);
  const macStyle = data.getUint16(head.offset + 44);
  const ascender = data.getInt16(hhea.offset + 4);
  const descender = data.getInt16(hhea.offset + 6);
  const lineGap = data.getInt16(hhea.offset + 8);
  const weight = data.getUint16(os2.offset + 4);
  const fsType = data.getUint16(os2.offset + 8);
  const fsSelection = data.getUint16(os2.offset + 62);
  const familyClass = data.getInt16(os2.offset + 30) >> 8;
  const family = nameOf(t, 16) ?? nameOf(t, 1);
  if (!family || unitsPerEm === 0) throw new FontFileError('The font has no family name.');
  const has = cmapLookup(t);
  return {
    outlines,
    family,
    subfamily: nameOf(t, 17) ?? nameOf(t, 2) ?? '',
    weight,
    italic: (fsSelection & 0x0001) !== 0 || (macStyle & 0x0002) !== 0,
    bold: (fsSelection & 0x0020) !== 0 || weight >= 600,
    embedding: embeddingOf(fsType),
    license: (nameOf(t, 13) ?? '').slice(0, 500),
    category: familyClass >= 1 && familyClass <= 7 ? 'serif' : 'sans-serif',
    lineRatio: Math.round(((ascender - descender + lineGap) / unitsPerEm) * 1000) / 1000,
    missing: (text) => {
      try {
        return [...new Set(text)].filter((ch) => !has(ch.codePointAt(0) ?? 0));
      } catch {
        // Offsets pointing outside the file: a damaged character map.
        throw new FontFileError('The font’s character map is damaged.');
      }
    },
  };
}
