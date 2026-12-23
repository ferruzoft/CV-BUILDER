import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readFontFile, REQUIRED_CHARACTERS } from '@core/themes/font-file';
import { BUNDLED_FONTS, findFont, fontFaceCss, registerUserFonts } from '@core/themes/fonts';
import { addFontFamily, loadUserFonts } from '../../src/main/fonts/font-library';

const ROOT = resolve(__dirname, '../..');
const ATKINSON = join(ROOT, 'fixtures/fonts/atkinson-hyperlegible');
const file = (style: string) => ({
  name: `AtkinsonHyperlegible-${style}.ttf`,
  bytes: new Uint8Array(readFileSync(join(ATKINSON, `AtkinsonHyperlegible-${style}.ttf`))),
});

/** A copy of the regular file with one table tag renamed, or two bytes of OS/2 changed. */
function patched(change: (bytes: Uint8Array, view: DataView) => void) {
  const original = file('Regular');
  const bytes = original.bytes.slice();
  change(bytes, new DataView(bytes.buffer));
  return { name: 'patched.ttf', bytes };
}
function tableOffset(bytes: Uint8Array, tag: string): { record: number; offset: number } {
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < view.getUint16(4); i++) {
    const record = 12 + i * 16;
    if (String.fromCharCode(...bytes.subarray(record, record + 4)) === tag) {
      return { record, offset: view.getUint32(record + 8) };
    }
  }
  throw new Error(`no ${tag}`);
}

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'cvb-fonts-'));
});
afterEach(() => {
  registerUserFonts([]);
  rmSync(dir, { recursive: true, force: true });
});

describe('readFontFile (ADR 0022)', () => {
  it.each(
    BUNDLED_FONTS.flatMap((f) => Object.entries(f.files).map(([style, path]) => [f, style, path] as const)),
  )('%s %s: names, style, embedding and the line ratio measured by hand', (font, style, path) => {
    const info = readFontFile(new Uint8Array(readFileSync(join(ROOT, 'resources/fonts', path))));
    expect(info.family).toBe(font.family);
    expect(info.bold).toBe(style === 'bold' || style === 'boldItalic');
    expect(info.italic).toBe(style === 'italic' || style === 'boldItalic');
    expect(info.embedding).toBe('installable');
    expect(info.outlines).toBe('truetype');
    expect(info.category).toBe(font.category);
    expect(Math.abs(info.lineRatio - font.lineRatio)).toBeLessThan(0.001);
    expect(info.missing(REQUIRED_CHARACTERS)).toEqual([]);
  });

  it('reports characters a font lacks', () => {
    const info = readFontFile(file('Regular').bytes);
    expect(info.missing('a€\u4e2d')).toEqual(['\u4e2d']);
  });

  it('refuses what is not a single TrueType/OpenType font', () => {
    expect(() => readFontFile(new TextEncoder().encode('not a font at all'))).toThrow();
    expect(() => readFontFile(new TextEncoder().encode('wOFF0000000000000000'))).toThrow(/woff/i);
    expect(() => readFontFile(new TextEncoder().encode('ttcf0000000000000000'))).toThrow(/collection/i);
  });
});

describe('the user font library', () => {
  it('adds a family from its four files, loads it back and serves its faces', async () => {
    const files = ['Regular', 'Bold', 'Italic', 'BoldItalic'].map(file);
    const result = await addFontFamily(dir, files, []);
    expect(result).toEqual({
      status: 'added',
      family: 'Atkinson Hyperlegible',
      styles: ['regular', 'bold', 'italic', 'boldItalic'],
      folder: 'atkinson-hyperlegible',
    });
    expect(readdirSync(dir)).toEqual(['atkinson-hyperlegible']);
    const { fonts, errors } = await loadUserFonts(dir);
    expect(errors).toEqual([]);
    expect(fonts[0]).toMatchObject({
      family: 'Atkinson Hyperlegible',
      source: 'user',
      category: 'sans-serif',
      files: {
        regular: 'atkinson-hyperlegible/Regular.ttf',
        boldItalic: 'atkinson-hyperlegible/BoldItalic.ttf',
      },
    });
    registerUserFonts(fonts);
    expect(findFont('atkinson hyperlegible')?.source).toBe('user');
    expect(findFont('Arimo')?.source).toBe('bundled');
  });

  it('accepts the regular file alone; only the faces it has are declared', async () => {
    expect(await addFontFamily(dir, [file('Regular')], [])).toMatchObject({
      status: 'added',
      styles: ['regular'],
    });
    const { fonts } = await loadUserFonts(dir);
    const font = fonts[0];
    if (!font) throw new Error('not loaded');
    const css = fontFaceCss(font, (f) => `x/${f}`);
    expect(css.match(/@font-face/g)).toHaveLength(1);
    expect(css).toContain('font-weight:400;font-style:normal');
  });

  it.each([
    ['no regular file', () => [file('Bold')], 'noRegular'],
    ['two files with the same style', () => [file('Regular'), file('Regular')], 'duplicateStyle'],
    [
      'a bundled family',
      () => [
        {
          name: 'Lato.ttf',
          bytes: new Uint8Array(readFileSync(join(ROOT, 'resources/fonts/lato/Lato-Regular.ttf'))),
        },
      ],
      'bundled',
    ],
    [
      'files of different families',
      () => [
        file('Regular'),
        {
          name: 'Lato-Bold.ttf',
          bytes: new Uint8Array(readFileSync(join(ROOT, 'resources/fonts/lato/Lato-Bold.ttf'))),
        },
      ],
      'mixedFamilies',
    ],
    [
      'something that is not a font',
      () => [{ name: 'x.ttf', bytes: new TextEncoder().encode('hello') }],
      'notFont',
    ],
    [
      'a licence that forbids embedding',
      () => [
        patched((b, v) => {
          v.setUint16(tableOffset(b, 'OS/2').offset + 8, 0x0002);
        }),
      ],
      'restricted',
    ],
    [
      'PostScript (CFF) outlines',
      () => [
        patched((b) => {
          b.set(new TextEncoder().encode('CFF '), tableOffset(b, 'glyf').record);
        }),
      ],
      'postscriptOutlines',
    ],
    [
      // SA-20261223-16: it used to be installed, then refused at every start, and could not be removed.
      'a line height outside what the app lays out (font.json would be invalid)',
      () => [
        patched((b, v) => {
          v.setInt16(tableOffset(b, 'hhea').offset + 4, 32000);
        }),
      ],
      'notFont',
    ],
  ] as const)('refuses %s', async (_label, files, reason) => {
    expect(await addFontFamily(dir, files(), [])).toMatchObject({ status: 'error', reason });
    expect(readdirSync(dir).filter((n) => !n.startsWith('.'))).toEqual([]);
  });

  it('refuses a family name that could break out of CSS (a hostile font file)', async () => {
    // Every "A" of the name table becomes "<": the family reads "<tkinson Hyperlegible".
    const hostile = patched((b) => {
      const name = tableOffset(b, 'name');
      const view = new DataView(b.buffer);
      const length = view.getUint32(name.record + 12);
      for (let i = name.offset; i < name.offset + length; i++) if (b[i] === 0x41) b[i] = 0x3c;
    });
    const result = await addFontFamily(dir, [hostile], []);
    expect(result).toMatchObject({ status: 'error', reason: 'notFont' });
    expect(readdirSync(dir).filter((n) => !n.startsWith('.'))).toEqual([]);
  });

  it('refuses a damaged character map instead of failing', async () => {
    const damaged = patched((b, v) => {
      const cmap = tableOffset(b, 'cmap').offset;
      for (let i = 0; i < v.getUint16(cmap + 2); i++) {
        const sub = cmap + v.getUint32(cmap + 4 + i * 8 + 4);
        if (v.getUint16(sub) !== 4) continue;
        const segments = v.getUint16(sub + 6) / 2;
        const rangeOffsets = sub + 14 + segments * 6 + 2;
        for (let s = 0; s < segments; s++) v.setUint16(rangeOffsets + s * 2, 0xfffe);
      }
    });
    const result = await addFontFamily(dir, [damaged], []);
    expect(result.status).toBe('error');
  });

  it('never replaces a font already added, and keeps a folder that is in the way', async () => {
    await addFontFamily(dir, [file('Regular')], []);
    const { fonts } = await loadUserFonts(dir);
    expect(await addFontFamily(dir, [file('Regular')], fonts)).toMatchObject({
      status: 'error',
      reason: 'exists',
    });
    // An unrelated folder with the slug's name: the family goes next to it.
    rmSync(join(dir, 'atkinson-hyperlegible'), { recursive: true });
    mkdirSync(join(dir, 'atkinson-hyperlegible'));
    writeFileSync(join(dir, 'atkinson-hyperlegible', 'note.txt'), 'mine');
    expect(await addFontFamily(dir, [file('Regular')], [])).toMatchObject({ status: 'added' });
    expect(readdirSync(dir).sort()).toEqual(['atkinson-hyperlegible', 'atkinson-hyperlegible-2']);
    expect(readFileSync(join(dir, 'atkinson-hyperlegible', 'note.txt'), 'utf8')).toBe('mine');
  });

  it('reports a broken font folder instead of failing', async () => {
    mkdirSync(join(dir, 'broken'));
    writeFileSync(join(dir, 'broken', 'font.json'), '{"family":"X"}');
    const { fonts, errors } = await loadUserFonts(dir);
    expect(fonts).toEqual([]);
    expect(errors).toHaveLength(1);
  });
});
