import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { deflateSync, inflateSync } from 'node:zlib';
import { DOMParser } from '@xmldom/xmldom';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { renderDocx, type DocxFontFiles } from '@core/export/docx';
import { addFontFallback, readDocxMetadata, verifyDocxMetadata, xmlText } from '@core/export/docx-metadata';
import { themeResolveOptions } from '@core/export/formats';
import { proposeMetadata } from '@core/metadata/propose';
import { itemName } from '@core/render/html';
import { ratingAltText } from '@core/render/rating-graphics';
import { encodePng, parseHexColor, ratingImage } from '@core/render/rating-raster';
import { resolveCv } from '@core/resolver/resolve';
import type { ResolvedCv, ResolvedRating } from '@core/resolver/types';
import { defaultDisplay, type Theme } from '@core/themes/manifest';
import { defaultVariant } from '@core/variants/schema';
import { builtinThemeIds, fixtureDocument, loadTheme } from './helpers';

const deflate = (data: Uint8Array) => deflateSync(data);
const FONTS = resolve(__dirname, '../../../resources/fonts/arimo');
const arimo: DocxFontFiles = {
  regular: readFileSync(join(FONTS, 'Arimo-Regular.ttf')),
  bold: readFileSync(join(FONTS, 'Arimo-Bold.ttf')),
  italic: readFileSync(join(FONTS, 'Arimo-Italic.ttf')),
  boldItalic: readFileSync(join(FONTS, 'Arimo-BoldItalic.ttf')),
};
const NOW = new Date('2026-12-18T12:00:00.000Z');

function resolved(theme: Theme, locale = 'en', pageSize: 'A4' | 'Letter' = 'Letter'): ResolvedCv {
  return resolveCv(fixtureDocument(), { ...defaultVariant(locale), pageSize }, themeResolveOptions(theme));
}

async function parts(bytes: Uint8Array): Promise<Map<string, string>> {
  const zip = await JSZip.loadAsync(bytes);
  const out = new Map<string, string>();
  for (const name of Object.keys(zip.files)) {
    if (/\.(xml|rels)$/.test(name)) out.set(name, (await zip.file(name)?.async('string')) ?? '');
  }
  return out;
}

/** Text of word/document.xml in document order, one line per paragraph. */
function documentText(xml: string): string {
  return xml
    .split('</w:p>')
    .map((p) =>
      [...p.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:tab\/>/g)]
        .map((m) => (m[0] === '<w:tab/>' ? '\t' : (m[1] ?? '')))
        .join(''),
    )
    .join('\n')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"');
}

const cache = new Map<string, Promise<Uint8Array>>();
function docx(themeId: string, options: { locale?: string; font?: boolean } = {}): Promise<Uint8Array> {
  const key = `${themeId}|${options.locale ?? 'en'}|${String(options.font ?? true)}`;
  let p = cache.get(key);
  if (!p) {
    const theme = loadTheme(themeId);
    p = renderDocx(resolved(theme, options.locale), theme, {
      deflate,
      now: NOW,
      ...(options.font === false ? {} : { font: arimo, fallbackFont: 'Arial' }),
    });
    cache.set(key, p);
  }
  return p;
}

describe('rating pictures (PNG)', () => {
  const rating = (value: number): ResolvedRating => ({ value, max: 5, levelId: '', levelLabel: '' });

  function decode(png: Uint8Array) {
    const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
    const width = view.getUint32(16);
    const height = view.getUint32(20);
    const idatLength = view.getUint32(33);
    const raw = inflateSync(png.subarray(41, 41 + idatLength));
    const pixel = (x: number, y: number) => {
      const o = y * (width * 4 + 1) + 1 + x * 4;
      return [raw[o], raw[o + 1], raw[o + 2], raw[o + 3]];
    };
    return { width, height, raw, pixel };
  }

  it('encodes a valid RGBA PNG', () => {
    const png = encodePng(2, 1, new Uint8Array([255, 0, 0, 255, 0, 0, 255, 128]), deflate);
    expect([...png.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    expect(new TextDecoder().decode(png.subarray(12, 16))).toBe('IHDR');
    const { width, height, raw } = decode(png);
    expect([width, height]).toEqual([2, 1]);
    expect([...raw]).toEqual([0, 255, 0, 0, 255, 0, 0, 255, 128]);
  });

  it('draws filled, half and empty stars with the theme colors', () => {
    const image = ratingImage(rating(2.5), 'stars', { on: '#d6a419', off: '#cfcfcf' }, deflate, 4);
    expect(image.height).toBe(12);
    expect(image.width).toBeCloseTo(68, 1);
    const { width, height, pixel } = decode(image.png);
    expect([width, height]).toEqual([272, 48]);
    const star = (i: number, dx: number) => pixel(Math.round((i * 28 + 12 + dx) * 2), 24);
    expect(star(0, 0)).toEqual([0xd6, 0xa4, 0x19, 255]); // full
    expect(star(2, -3)).toEqual([0xd6, 0xa4, 0x19, 255]); // left half of the half star
    expect(star(2, 3)).toEqual([0xcf, 0xcf, 0xcf, 255]); // right half
    expect(star(4, 0)).toEqual([0xcf, 0xcf, 0xcf, 255]); // empty
    expect(pixel(0, 0)[3]).toBe(0); // transparent background
  });

  it('draws dots and bars', () => {
    const dots = ratingImage(rating(3), 'dots', { on: '#000', off: '#fff' }, deflate);
    const bar = ratingImage(rating(4), 'bars', { on: '#000', off: '#fff' }, deflate);
    expect([dots.width, dots.height]).toEqual([52.8, 8]);
    expect([bar.width, bar.height]).toEqual([60, 5]);
    const b = decode(bar.png);
    expect(b.pixel(Math.round(b.width * 0.5), 10)).toEqual([0, 0, 0, 255]);
    expect(b.pixel(Math.round(b.width * 0.9), 10)).toEqual([255, 255, 255, 255]);
  });

  it('parses short and long hex colors', () => {
    expect(parseHexColor('#abc')).toEqual([0xaa, 0xbb, 0xcc, 255]);
    expect(parseHexColor('#12345680')).toEqual([0x12, 0x34, 0x56, 0x80]);
  });

  it('describes the picture in the document language', () => {
    expect(ratingAltText(rating(4.5), 'stars', 'es')).toBe('4,5 de 5 estrellas');
    expect(ratingAltText(rating(4), 'stars', 'en')).toBe('4 of 5 stars');
    expect(ratingAltText(rating(3), 'dots', 'pt')).toBe('3 de 5 pontos');
    expect(ratingAltText(rating(3), 'bars', 'en')).toBe('3 of 5');
  });
});

describe.each(builtinThemeIds())('DOCX for theme %s', (themeId) => {
  it('is a well-formed OOXML package', async () => {
    const all = await parts(await docx(themeId));
    for (const name of [
      '[Content_Types].xml',
      'word/document.xml',
      'docProps/core.xml',
      'docProps/app.xml',
    ]) {
      expect(all.has(name), name).toBe(true);
    }
    for (const [name, xml] of all) {
      const errors: string[] = [];
      new DOMParser({
        onError: (level, message) => {
          if (level !== 'warning') errors.push(message);
        },
      }).parseFromString(xml, 'text/xml');
      expect(errors, name).toEqual([]);
    }
  });

  it('contains every section title, entry and bullet of the resolved CV as real text', async () => {
    const theme = loadTheme(themeId);
    const cv = resolved(theme);
    const text = documentText((await parts(await docx(themeId))).get('word/document.xml') ?? '');
    expect(text).toContain(cv.profile.name);
    for (const s of cv.sections) {
      expect(text).toContain(s.title);
      const style = theme.manifest.sections[s.role];
      const display = style?.display ?? defaultDisplay(s.type, cv.ratingStyle);
      for (const item of s.items) {
        // Entry layouts show organization, title and bullets; the others show the item's name.
        const values =
          display === 'detailed' || display === 'compact'
            ? [item.organization, item.title, ...item.bullets]
            : [
                display === 'levels' || display === 'grid' || display === 'stacked' || display === 'inline'
                  ? item.title
                  : itemName(item, style?.useShortTitle ?? false),
              ];
        for (const value of values) {
          if (value) expect(text, `${s.id}: ${value}`).toContain(value);
        }
      }
    }
    expect(text).not.toMatch(/[★☆]/);
  });

  it('writes the page size and margins of the variant and theme', async () => {
    const xml = (await parts(await docx(themeId))).get('word/document.xml') ?? '';
    expect(xml).toMatch(/<w:pgSz w:w="12240" w:h="15840"/);
    const m = loadTheme(themeId).manifest.tokens.margins;
    const tw = (mm: number) => String(Math.round((mm * 1440) / 25.4));
    expect(xml).toContain(
      `w:top="${tw(m.top)}" w:right="${tw(m.right)}" w:bottom="${tw(m.bottom)}" w:left="${tw(m.left)}"`,
    );
  });
});

describe('DOCX layout and pictures', () => {
  it('keeps the HTML reading order: sidebar (name, contact, skills) before the main column', async () => {
    const text = documentText((await parts(await docx('teal-sidebar'))).get('word/document.xml') ?? '');
    const at = (s: string) => text.indexOf(s);
    expect(at('Ana Lucía Ejemplo Núñez')).toBeGreaterThanOrEqual(0);
    // Headings are uppercase through w:caps, so the text itself keeps its case.
    expect(at('Ana Lucía Ejemplo Núñez')).toBeLessThan(at('Contact'));
    expect(at('Cypress')).toBeLessThan(at('Northwind Logistics'));
  });

  it('merges the sidebar cell over unsplittable rows so headings stay with their first entry', async () => {
    const xml = (await parts(await docx('teal-sidebar'))).get('word/document.xml') ?? '';
    expect(xml.match(/<w:vMerge w:val="restart"\/>/g)).toHaveLength(1);
    expect((xml.match(/<w:vMerge(?: w:val="continue")?\/>/g) ?? []).length).toBeGreaterThan(5);
    expect((xml.match(/<w:cantSplit\/>/g) ?? []).length).toBeGreaterThan(5);
  });

  it('inserts ratings as pictures with alternative text (stars) and as text (text style)', async () => {
    const stars = await readDocxMetadata(await docx('navy-executive'));
    const cv = resolved(loadTheme('navy-executive'));
    const rated = cv.sections.flatMap((s) => s.items).filter((i) => i.rating).length;
    expect(stars.pictures).toBe(rated);
    expect(stars.picturesWithAltText).toBe(rated);
    const xml = (await parts(await docx('navy-executive'))).get('word/document.xml') ?? '';
    expect(xml).toContain('descr="4.5 of 5 stars"');

    const text = await readDocxMetadata(await docx('minimal-ats'));
    expect(text.pictures).toBe(0);
    const doc = documentText((await parts(await docx('minimal-ats'))).get('word/document.xml') ?? '');
    expect(doc).toMatch(/Expert: .*Cypress/);
  });

  it('identical ratings share one picture in the package', async () => {
    const zip = await JSZip.loadAsync(await docx('navy-executive'));
    const media = Object.keys(zip.files).filter((n) => n.startsWith('word/media/'));
    const distinct = new Set(
      resolved(loadTheme('navy-executive'))
        .sections.flatMap((s) => s.items)
        .flatMap((i) => (i.rating ? [i.rating.value] : [])),
    );
    expect(media.length).toBe(distinct.size);
  });

  it('renders A4 and a theme without a docx block', async () => {
    const theme = loadTheme('minimal-ats');
    const manifest = structuredClone(theme.manifest);
    delete manifest.docx;
    const bare: Theme = { ...theme, manifest };
    const bytes = await renderDocx(resolved(bare, 'es', 'A4'), bare, { deflate, now: NOW });
    const xml = (await parts(bytes)).get('word/document.xml') ?? '';
    expect(xml).toMatch(/<w:pgSz w:w="11906" w:h="16838"/);
    expect(documentText(xml)).toContain('Northwind Logistics');
  });
});

describe('DOCX metadata', () => {
  it('writes and reads back core, app and custom properties', async () => {
    const theme = loadTheme('navy-executive');
    const cv = resolved(theme);
    const read = await readDocxMetadata(await docx('navy-executive'));
    expect(read.title).toBe(cv.metadata.title);
    expect(read.author).toBe(cv.metadata.author);
    expect(read.lastModifiedBy).toBe(cv.metadata.author);
    expect(read.subject).toBe(cv.metadata.subject);
    expect(read.description).toBe(cv.metadata.description);
    expect(read.category).toBe('Curriculum Vitae');
    expect(read.language).toBe('en');
    expect(read.application).toBe('CV Builder');
    expect(read.keywords).not.toMatch(/,,|\s,/);
    expect(read.created).toBe('2026-12-18T12:00:00Z');
    expect(read.customProperties.length).toBeGreaterThan(0);
    expect(read.customProperties).toEqual(
      cv.metadata.customProperties.map((p) => ({ key: p.key, value: p.value })),
    );
    expect(verifyDocxMetadata(cv.metadata, read, { embeddedFont: 'Arimo' })).toEqual([]);
  });

  it('localizes the category', () => {
    expect(proposeMetadata(fixtureDocument(), 'es').category).toBe('Currículum vítae');
    expect(proposeMetadata(fixtureDocument(), 'pt').category).toBe('Currículo');
  });

  it('embeds the theme font and declares its metric-compatible fallback', async () => {
    const zip = await JSZip.loadAsync(await docx('minimal-ats'));
    const fontTable = (await zip.file('word/fontTable.xml')?.async('string')) ?? '';
    expect(fontTable).toMatch(/<w:font w:name="Arimo"><w:altName w:val="Arial"\/>/);
    expect(fontTable).toContain('<w:embedRegular');
    expect(fontTable).toContain('<w:embedBold');
    const settings = (await zip.file('word/settings.xml')?.async('string')) ?? '';
    expect(settings).toContain('embedTrueTypeFonts');
    expect((await readDocxMetadata(await docx('minimal-ats'))).embeddedFonts).toEqual(['Arimo']);
  });

  it('without font files it only names the font, and verification reports it when expected', async () => {
    const cv = resolved(loadTheme('minimal-ats'));
    const read = await readDocxMetadata(await docx('minimal-ats', { font: false }));
    expect(read.embeddedFonts).toEqual([]);
    expect(verifyDocxMetadata(cv.metadata, read, { embeddedFont: 'Arimo' })).toEqual([
      { field: 'font:embedded', expected: 'Arimo', actual: '' },
    ]);
  });

  it('detects a file whose properties differ from what was meant to be written', async () => {
    const cv = resolved(loadTheme('minimal-ats'));
    const zip = await JSZip.loadAsync(await docx('minimal-ats'));
    const core = (await zip.file('docProps/core.xml')?.async('string')) ?? '';
    zip.file(
      'docProps/core.xml',
      core.replace(/<dc:title>[^<]*<\/dc:title>/, '<dc:title>Changed</dc:title>'),
    );
    const tampered = await zip.generateAsync({ type: 'uint8array' });
    const mismatches = verifyDocxMetadata(cv.metadata, await readDocxMetadata(tampered));
    expect(mismatches).toEqual([{ field: 'title', expected: cv.metadata.title, actual: 'Changed' }]);
  });

  it('escapes markup and drops characters XML cannot hold', async () => {
    expect(xmlText('a & b < c > "d"\u0001')).toBe('a &amp; b &lt; c &gt; &quot;d&quot;');
    const theme = loadTheme('minimal-ats');
    const cv = resolved(theme);
    cv.metadata.title = 'R&D <QA> "lead"';
    cv.metadata.customProperties = [
      { key: 'Puesto & área', value: '<remoto> & "híbrido"', formats: ['docx'] },
      { key: 'Only PDF', value: 'x', formats: ['pdf'] },
    ];
    const read = await readDocxMetadata(await renderDocx(cv, theme, { deflate, now: NOW }));
    expect(read.title).toBe('R&D <QA> "lead"');
    expect(read.customProperties).toEqual([{ key: 'Puesto & área', value: '<remoto> & "híbrido"' }]);
  });

  it('omits the application name when the variant asks for it (privacy)', async () => {
    const theme = loadTheme('minimal-ats');
    const cv = resolved(theme);
    cv.metadata.generator = '';
    const bytes = await renderDocx(cv, theme, { deflate, now: NOW });
    const app = (await parts(bytes)).get('docProps/app.xml') ?? '';
    expect(app).not.toContain('Application');
    expect(verifyDocxMetadata(cv.metadata, await readDocxMetadata(bytes))).toEqual([]);
  });

  it('adds the fallback font only once and leaves unknown fonts alone', () => {
    const table = '<w:fonts><w:font w:name="Arimo"><w:charset w:val="00"/></w:font></w:fonts>';
    const once = addFontFallback(table, 'Arimo', 'Arial');
    expect(addFontFallback(once, 'Arimo', 'Arial')).toBe(once);
    expect(addFontFallback(table, 'Lato', 'Arial')).toBe(table);
  });
});
