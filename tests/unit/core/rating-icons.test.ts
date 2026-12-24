import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { deflateSync, inflateSync } from 'node:zlib';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { runAtsChecks } from '@core/ats/rules';
import { renderDocx } from '@core/export/docx';
import { themeResolveOptions } from '@core/export/formats';
import { iconUnit, ICON_PATH_DATA, ratingIconSchema, resolveIcon, type RatingIcon } from '@core/rating/icon';
import { IconSvgException, iconFromSvg, type IconSvgError } from '@core/rating/icon-svg';
import {
  applyMatrix,
  arcToCubics,
  flatten,
  parsePath,
  parseTransform,
  PathError,
  serializePath,
  type Point,
  type Segment,
} from '@core/rating/svg-path';
import { renderHtml } from '@core/render/html';
import { ratingAltText, ratingDefs, ratingMarkup } from '@core/render/rating-graphics';
import { ratingImage } from '@core/render/rating-raster';
import { resolveCv } from '@core/resolver/resolve';
import type { ResolvedRating } from '@core/resolver/types';
import { defaultVariant } from '@core/variants/schema';
import { fixtureDocument, loadTheme } from './helpers';

const TOOTH = readFileSync(resolve(__dirname, '../../../fixtures/icons/tooth.svg'), 'utf8');
const OUTLINE = readFileSync(resolve(__dirname, '../../../fixtures/icons/outline-star.svg'), 'utf8');
const deflate = (data: Uint8Array) => deflateSync(data);

const svg = (body: string, attrs = 'viewBox="0 0 24 24"') =>
  `<svg xmlns="http://www.w3.org/2000/svg" ${attrs}>${body}</svg>`;

function icon(geometry = iconFromSvg(TOOTH), units: Record<string, string> = {}): RatingIcon {
  return ratingIconSchema.parse({ schemaVersion: 1, id: 'tooth', name: 'Tooth', units, ...geometry });
}

const ends = (segments: Segment[]) =>
  segments.map((s) => (s.type === 'Z' ? 'Z' : `${s.type}${s.to.join(',')}`));
const close = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6;

function failure(text: string): IconSvgError {
  try {
    iconFromSvg(text);
  } catch (error) {
    if (error instanceof IconSvgException) return error.reason;
    throw error;
  }
  throw new Error('expected a failure');
}

/** Pixel reader for the single-IDAT RGBA PNGs `encodePng` writes. */
function decode(png: Uint8Array) {
  const view = new DataView(png.buffer, png.byteOffset);
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  const raw = inflateSync(png.subarray(41, 41 + view.getUint32(33)));
  return {
    width,
    height,
    pixel: (x: number, y: number) => {
      const o = y * (width * 4 + 1) + 1 + x * 4;
      return [raw[o], raw[o + 1], raw[o + 2], raw[o + 3]];
    },
  };
}

describe('SVG path data', () => {
  it('reads every command, relative and absolute, into absolute M/L/C/Z', () => {
    expect(ends(parsePath('M1 2 3 4h5v-2H0V0zl1 1'))).toEqual([
      'M1,2',
      'L3,4',
      'L8,4',
      'L8,2',
      'L0,2',
      'L0,0',
      'Z',
      'L2,3',
    ]);
    expect(ends(parsePath('m1 1 2 2'))).toEqual(['M1,1', 'L3,3']);
    // Compact numbers: "1.5.5" is 1.5 and .5; "-1-2" is -1 and -2; exponents.
    expect(ends(parsePath('M1.5.5L-1-2l1e1,2E0'))).toEqual(['M1.5,0.5', 'L-1,-2', 'L9,0']);
    const c = parsePath('M0 0C1 1 2 1 3 0S5-1 6 0');
    expect(c[2]).toMatchObject({ type: 'C', c1: [4, -1], to: [6, 0] }); // S reflects the previous control
    const q = parsePath('M0 0Q3 3 6 0T12 0');
    expect(q[1]).toMatchObject({ type: 'C', c1: [2, 2], c2: [4, 2], to: [6, 0] });
    expect(q[2]).toMatchObject({ c1: [8, -2], to: [12, 0] }); // T reflects the previous quadratic control
    expect(parsePath('M0 0S1 1 2 2')[1]).toMatchObject({ c1: [0, 0] });
  });

  it('accepts arc flags without separators and draws arcs on the ellipse', () => {
    const segments = parsePath('M0 0a5 5 0 105 5');
    expect(segments.length).toBeGreaterThan(1);
    expect(close((segments.at(-1) as { to: Point }).to, [5, 5])).toBe(true);
    // A half circle from (-10,0) to (10,0) centred on the origin: every end point lies on the circle.
    const half = arcToCubics([-10, 0], 10, 10, 0, false, true, [10, 0]);
    expect(half).toHaveLength(2);
    for (const s of half) if (s.type === 'C') expect(Math.hypot(...s.to)).toBeCloseTo(10, 6);
    expect(close((half[0] as { to: Point }).to, [0, -10])).toBe(true); // sweep 1 goes through the top
    // Radii too small are scaled up; zero radii make a line; equal end points draw nothing.
    expect(arcToCubics([0, 0], 1, 1, 0, false, true, [10, 0]).length).toBeGreaterThan(0);
    expect(arcToCubics([0, 0], 0, 3, 0, false, true, [10, 0])).toEqual([{ type: 'L', to: [10, 0] }]);
    expect(arcToCubics([1, 1], 3, 3, 0, false, true, [1, 1])).toEqual([]);
  });

  it('refuses bad syntax and absurdly long paths', () => {
    expect(() => parsePath('10 10')).toThrow(PathError);
    expect(() => parsePath('M0 0 L')).toThrow(PathError);
    expect(() => parsePath('M0 0a1 1 0 2 0 1 1')).toThrow(/arc flag/);
    expect(() => parsePath('M0 0Z 1 1')).toThrow(PathError);
    expect(() => parsePath('M0 0 X1 1')).toThrow(PathError);
    expect(() => parsePath(`M0 0${'l1 1'.repeat(7000)}`)).toThrow(/too many/);
  });

  it('applies transforms the way SVG does', () => {
    expect(applyMatrix(parseTransform('translate(10 5) scale(2)'), [1, 1])).toEqual([12, 7]);
    const r = applyMatrix(parseTransform('rotate(90 10 10)'), [20, 10]);
    expect(r[0]).toBeCloseTo(10);
    expect(r[1]).toBeCloseTo(20);
    expect(applyMatrix(parseTransform('matrix(1 0 0 1 3 4), scale(1,2)'), [1, 1])).toEqual([4, 6]);
    expect(applyMatrix(parseTransform('skewX(45)'), [0, 2])[0]).toBeCloseTo(2);
    expect(applyMatrix(parseTransform('skewY(45)'), [2, 0])[1]).toBeCloseTo(2);
    expect(applyMatrix(parseTransform('scale(3)'), [1, 1])).toEqual([3, 3]);
    expect(() => parseTransform('perspective(3)')).toThrow(PathError);
    expect(() => parseTransform('matrix(1 2)')).toThrow(PathError);
  });

  it('serializes with rounded numbers and flattens closed polygons', () => {
    expect(serializePath(parsePath('M0.004 -0.004L1.236 2C1 1 2 2 3 3Z'))).toBe('M0 0L1.24 2C1 1 2 2 3 3Z');
    const polygons = flatten(parsePath('M0 0H4V4H0ZM10 10C10 20 20 20 20 10Z L5 5'));
    expect(polygons).toHaveLength(2);
    expect(polygons[0]).toHaveLength(4);
    expect((polygons[1] ?? []).length).toBeGreaterThan(10);
  });
});

describe('icons from SVG files', () => {
  it('keeps filled shapes, normalized to a box 24 units high', () => {
    const g = iconFromSvg(TOOTH);
    expect(g.width).toBe(24);
    expect(g.shapes).toHaveLength(1);
    expect(g.shapes[0]?.evenOdd).toBe(true);
    for (const s of g.shapes) expect(s.d).toMatch(ICON_PATH_DATA);
    // A 48×32 viewBox becomes 36 × 24, with the viewBox origin moved to 0,0.
    const wide = iconFromSvg(svg('<rect x="10" y="-5" width="48" height="32"/>', 'viewBox="10 -5 48 32"'));
    expect(wide.width).toBe(36);
    expect(wide.shapes[0]?.d).toBe('M0 0L36 0L36 24L0 24Z');
  });

  it('turns every basic shape into path data, with inherited transforms', () => {
    const g = iconFromSvg(
      svg(
        '<g transform="translate(12 0)"><rect width="6" height="6" rx="2"/><circle cx="3" cy="12" r="3"/></g>' +
          '<ellipse cx="3" cy="20" rx="3" ry="2"/><polygon points="0,0 6,0 3,6"/><polyline points="0 10 6 10 3 16"/>' +
          '<line x1="0" y1="0" x2="24" y2="24"/><rect width="0" height="5"/><circle r="0"/>',
      ),
    );
    expect(g.shapes).toHaveLength(5);
    expect(g.shapes[0]?.d.startsWith('M14 0L16 0C')).toBe(true); // rounded corner, moved by the group
    expect(g.shapes[3]?.d).toBe('M0 0L6 0L3 6Z');
  });

  it('drops everything that is not a filled shape, and nothing hostile reaches the output', () => {
    const text = svg(
      '<script>alert("x")</script><style>.hole{fill-rule:evenodd} .gone{display:none}</style>' +
        '<defs><path id="p" d="M0 0H24V24Z"/></defs><use href="#p"/><image href="https://example.com/x.png"/>' +
        '<text>Hi</text><foreignObject><div>html</div></foreignObject>' +
        '<a href="javascript:alert(1)"><rect width="4" height="4" onclick="alert(2)"/></a>' +
        '<rect class="gone" width="24" height="24"/><rect width="24" height="24" style="display:none"/>' +
        '<g visibility="hidden"><rect width="24" height="24"/></g><rect width="24" height="24" opacity="0"/>' +
        '<rect width="24" height="24" fill="none" stroke="black"/><rect width="24" height="24" fill-opacity="0"/>' +
        '<path class="hole" d="M8 8H16V16H8Z"/><g fill="none"><rect width="9" height="9"/></g>' +
        '<g fill="none"><rect width="9" height="9" fill="&#x23;000"/></g>',
    );
    const g = iconFromSvg(text);
    expect(g.shapes.map((s) => s.evenOdd)).toEqual([false, true, false]);
    const out = JSON.stringify(g);
    for (const word of ['alert', 'script', 'example.com', 'javascript', 'onclick', 'href'])
      expect(out).not.toContain(word);
  });

  it('reads presentation attributes, class rules and style declarations in CSS order', () => {
    const g = iconFromSvg(
      svg(
        '<style><![CDATA[/* c */ .a, .b { fill-rule: evenodd !important } .c{fill:none}]]></style>' +
          '<path class="a" d="M0 0H9V9Z"/><path class="c" fill="black" d="M0 0H9V9Z"/>' +
          '<path class="c" style="fill:red" d="M0 0H9V9Z"/><path fill-rule="evenodd" style="fill-rule:nonzero" d="M0 0H9V9Z"/>',
      ),
    );
    expect(g.shapes.map((s) => s.evenOdd)).toEqual([true, false, false]);
  });

  it('uses width and height without a viewBox, else the shapes’ own bounds', () => {
    expect(iconFromSvg(svg('<rect width="10" height="20"/>', 'width="10px" height="20"')).width).toBe(12);
    const bounds = iconFromSvg(svg('<rect x="5" y="5" width="20" height="10"/>', ''));
    expect(bounds.width).toBe(48);
    expect(bounds.shapes[0]?.d).toBe('M0 0L48 0L48 24L0 24Z');
  });

  it('refuses files that cannot be a rating icon, with a reason', () => {
    expect(failure('<html><body>no</body></html>')).toBe('notSvg');
    expect(failure('plain text')).toBe('notSvg');
    expect(failure(svg('<g><rect width="4" height="4"/></svg>'))).toBe('notSvg');
    expect(failure(svg(''))).toBe('noShapes');
    expect(failure(svg('<rect x="50" y="50" width="4" height="4"/>'))).toBe('noShapes');
    expect(failure(svg('<path d="M0 0"/>', ''))).toBe('noShapes');
    expect(failure(OUTLINE)).toBe('strokesOnly');
    expect(failure(svg('<rect width="4" height="4"/>', 'viewBox="0 0 100 10"'))).toBe('aspect');
    expect(failure(svg('<path d="M0 0 L"/>'))).toBe('badPath');
    expect(failure(svg('<rect width="4" height="4" transform="perspective(2)"/>'))).toBe('badPath');
    expect(failure(svg('<path d="M0 0H4V4Z"/>'.repeat(401)))).toBe('tooComplex');
    expect(failure(svg(`<path d="M0 0${'l1 1'.repeat(7000)}"/>`))).toBe('tooComplex');
    expect(failure(' '.repeat(600 * 1024))).toBe('tooComplex');
  });

  it('ignores comments, processing instructions, a DOCTYPE and content after the root', () => {
    const g = iconFromSvg(
      `<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY e "x">]><!-- <svg> -->${svg('<rect width="24" height="24"/>')}<rect/>`,
    );
    expect(g.shapes).toHaveLength(1);
  });
});

describe('the icon schema and unit names', () => {
  it('accepts only plain path data and sensible sizes', () => {
    const base = icon();
    expect(ratingIconSchema.safeParse(base).success).toBe(true);
    const bad = (patch: object) => ratingIconSchema.safeParse({ ...base, ...patch }).success;
    expect(bad({ shapes: [{ d: 'M0 0"/><script>alert(1)</script>', evenOdd: false }] })).toBe(false);
    expect(bad({ shapes: [{ d: 'M0 0A1 1 0 0 0 1 1', evenOdd: false }] })).toBe(false);
    expect(bad({ shapes: [] })).toBe(false);
    expect(bad({ width: 200 })).toBe(false);
    expect(bad({ id: '../x' })).toBe(false);
    expect(bad({ name: ' ' })).toBe(false);
  });

  it('names the unit in the CV’s language, then English, then any', () => {
    const i = icon(undefined, { es: 'muelas', en: 'teeth' });
    expect(iconUnit(i, 'es')).toBe('muelas');
    expect(iconUnit(i, 'es-MX')).toBe('muelas');
    expect(iconUnit(i, 'pt')).toBe('teeth');
    expect(iconUnit(icon(undefined, { pt: 'dentes' }), 'en')).toBe('dentes');
    expect(iconUnit(icon(undefined, {}), 'en')).toBe('');
  });
});

describe('icon ratings in every output', () => {
  const r = (value: number, max = 5): ResolvedRating => ({ value, max, levelId: '', levelLabel: '' });
  const tooth = resolveIcon(icon(undefined, { es: 'muelas', en: 'teeth' }), 'es');

  it('draws one icon per unit in HTML, the half clipped by a nested viewport, with its shapes written once', () => {
    const html = ratingMarkup(r(2.5), 'icon', 'es', tooth);
    expect(html).toContain('class="cv-rating cv-rating--icon"');
    expect(html).toContain('aria-label="2,5 de 5"');
    // Every unit in its own clipping viewport (shapes past the box stay in it), plus one for the half.
    expect(
      html.match(/<svg x="\d+" y="0" width="24" height="24" viewBox="0 0 24 24" overflow="hidden">/g),
    ).toHaveLength(5);
    expect(html.match(/var\(--cv-star\)/g)).toHaveLength(3); // two full and the left half
    expect(html).toContain('<svg x="56" y="0" width="12" height="24" viewBox="0 0 12 24" overflow="hidden">');
    expect(html.match(/<use href="#cv-icon"/g)).toHaveLength(6);
    expect(html).not.toMatch(/<path| id=/);
    expect(ratingDefs(tooth)).toMatch(/<g id="cv-icon"><path d="M[^"]+" fill-rule="evenodd"\/><\/g>/);
    expect(ratingDefs()).not.toContain('cv-icon');
    // Without an icon the style draws stars (the resolver never leaves it so).
    expect(ratingMarkup(r(3), 'icon', 'en')).toContain('cv-stars');
  });

  it('rasterizes the icon for Word: filled, the hole empty, the half split down the middle', () => {
    const square = resolveIcon(
      icon(iconFromSvg(svg('<path fill-rule="evenodd" d="M0 0H24V24H0ZM8 8H16V16H8Z"/>'))),
      'en',
    );
    const png = decode(
      ratingImage(r(0.5, 1), 'icon', { on: '#000000', off: '#ff0000' }, deflate, 4, square).png,
    );
    expect(png.width).toBe(48);
    expect(png.height).toBe(48);
    expect(png.pixel(2, 24)).toEqual([0, 0, 0, 255]); // left half: full colour
    expect(png.pixel(45, 24)).toEqual([255, 0, 0, 255]); // right half: empty colour
    expect(png.pixel(24, 24)[3]).toBe(0); // the even-odd hole
    const nonzero = resolveIcon(icon(iconFromSvg(svg('<path d="M0 0H24V24H0ZM8 8H16V16H8Z"/>'))), 'en');
    const solid = decode(
      ratingImage(r(1, 1), 'icon', { on: '#000000', off: '#ff0000' }, deflate, 4, nonzero).png,
    );
    expect(solid.pixel(24, 24)).toEqual([0, 0, 0, 255]); // same direction: no hole with nonzero
    expect(() => ratingImage(r(1), 'icon', { on: '#000', off: '#fff' }, deflate)).toThrow(/needs an icon/);
    expect(ratingAltText(r(2.5), 'icon', 'es', tooth)).toBe('2,5 de 5 muelas');
    expect(ratingAltText(r(2), 'icon', 'en')).toBe('2 of 5');
  });

  it('resolves the variant’s icon, else the theme’s, else falls back to stars', () => {
    const doc = fixtureDocument();
    const icons = [icon(undefined, { es: 'muelas', en: 'teeth' })];
    const variant = { ...defaultVariant('es'), ratingStyle: 'icon' as const };
    expect(resolveCv(doc, { ...variant, ratingIcon: 'tooth' }, { ratingIcons: icons }).ratingIcon?.unit).toBe(
      'muelas',
    );
    expect(resolveCv(doc, variant, { ratingIcons: icons, themeRatingIcon: 'tooth' }).ratingStyle).toBe(
      'icon',
    );
    const missing = resolveCv(doc, { ...variant, ratingIcon: 'gone' }, { ratingIcons: icons });
    expect(missing.ratingStyle).toBe('stars');
    expect(missing.ratingIcon).toBeUndefined();
    const theme = loadTheme('navy-executive');
    const themed = {
      ...theme,
      manifest: { ...theme.manifest, ratingStyle: 'icon' as const, ratingIcon: 'tooth' },
    };
    const cv = resolveCv(doc, defaultVariant('en'), { ...themeResolveOptions(themed), ratingIcons: icons });
    expect(cv.ratingIcon?.unit).toBe('teeth');
    expect(renderHtml(cv, themed, { fontFaces: '' })).toContain('cv-icons');
    const ats = runAtsChecks({ cv, theme: themed.manifest });
    expect(ats.find((f) => f.rule === 'textInImages')?.key).toBe('ratings');
  });

  it('puts icon pictures with their unit in the alt text into the DOCX', async () => {
    const theme = loadTheme('navy-executive');
    const themed = {
      ...theme,
      manifest: { ...theme.manifest, ratingStyle: 'icon' as const, ratingIcon: 'tooth' },
    };
    const cv = resolveCv(fixtureDocument(), defaultVariant('es'), {
      ...themeResolveOptions(themed),
      ratingIcons: [icon(undefined, { es: 'muelas' })],
    });
    const bytes = await renderDocx(cv, themed, { deflate });
    const xml = (await (await JSZip.loadAsync(bytes)).file('word/document.xml')?.async('string')) ?? '';
    expect(xml).toMatch(/descr="4,5 de 5 muelas"/);
  });
});

describe('limits found in review', () => {
  it('a stored icon must parse, stay near its box and stay simple, whatever made it', () => {
    const base = icon();
    const ok = (shapes: { d: string; evenOdd: boolean }[]) =>
      ratingIconSchema.safeParse({ ...base, shapes }).success;
    expect(ok([{ d: 'M', evenOdd: false }])).toBe(false);
    expect(ok([{ d: '1 2', evenOdd: false }])).toBe(false);
    expect(ok([{ d: `M0 0${'L1 1'.repeat(7000)}`, evenOdd: false }])).toBe(false);
    const half = { d: `M0 0${'L1 1'.repeat(3500)}`, evenOdd: false };
    expect(ok([half])).toBe(true);
    expect(ok([half, half])).toBe(false); // too many segments in total
    expect(ok([{ d: 'M0 0L5000 0L0 24Z', evenOdd: false }])).toBe(false);
  });

  it('shapes reaching absurdly far are refused with a reason instead of a broken icon', () => {
    expect(failure(svg('<path d="M0 0H24V24ZM0 0L100000000 0L0 1Z"/>'))).toBe('badPath');
  });

  it('hostile markup is read in linear time', () => {
    const big = (unit: string) => unit.repeat(Math.floor((500 * 1024) / unit.length));
    for (const text of [
      big('<!--'),
      big('<?'),
      big('<style'),
      big('<style>'),
      `<svg><style>${big('/*')}</style></svg>`,
      `<svg><style>${big('a')}</style></svg>`,
      big('<!DOCTYPE['),
      big('<a b=""'),
    ]) {
      const start = performance.now();
      try {
        iconFromSvg(text);
      } catch {
        // refused, as it should be
      }
      expect(performance.now() - start).toBeLessThan(2000);
    }
  });

  it('the largest icon the schema accepts still rasterizes in reasonable time', () => {
    // 6000 cubics crossing the whole box: the most edges any stored icon can give the rasterizer.
    const d = `M0 0${'C24 0 0 24 24 24C0 24 24 0 0 0'.repeat(2999)}`;
    const heavy = resolveIcon(ratingIconSchema.parse({ ...icon(), shapes: [{ d, evenOdd: false }] }), 'en');
    const start = performance.now();
    for (const value of [1, 1.5, 2, 2.5, 3])
      ratingImage(r5(value), 'icon', { on: '#000', off: '#fff' }, deflate, 4, heavy);
    expect(performance.now() - start).toBeLessThan(8000);
  });
});

function r5(value: number): ResolvedRating {
  return { value, max: 5, levelId: '', levelLabel: '' };
}
