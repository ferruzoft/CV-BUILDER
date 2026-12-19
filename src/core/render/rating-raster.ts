/**
 * Rating graphics as PNG, for formats that cannot embed our SVG (DOCX). Same geometry as the SVG in
 * rating-graphics.ts, rasterized with supersampling so edges stay smooth when printed.
 *
 * Pure TypeScript: the zlib compressor is injected (`node:zlib` in the main process and in tests),
 * so this module stays free of Node built-ins like the rest of src/core.
 */
import { starParts } from '../rating/rating';
import type { ResolvedRating } from '../resolver/types';

/** zlib-wrapped deflate (RFC 1950), e.g. `zlib.deflateSync`. */
export type Deflate = (data: Uint8Array) => Uint8Array;

export type GraphicRatingStyle = 'stars' | 'dots' | 'bars';

export interface RatingImage {
  png: Uint8Array;
  /** Display size in CSS pixels (1/96 in), the unit DOCX image sizes use. */
  width: number;
  height: number;
}

type Rgba = [number, number, number, number];

export function parseHexColor(hex: string): Rgba {
  let h = hex.replace(/^#/, '');
  if (h.length === 3 || h.length === 4) h = h.replace(/(.)/g, '$1$1');
  const n = (i: number) => parseInt(h.slice(i, i + 2), 16);
  return [n(0), n(2), n(4), h.length === 8 ? n(6) : 255];
}

// ------------------------------------------------------------------ PNG

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = (CRC_TABLE[(c ^ b) & 0xff] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** Encodes straight-alpha RGBA pixels as an 8-bit RGBA PNG. */
export function encodePng(width: number, height: number, rgba: Uint8Array, deflate: Deflate): Uint8Array {
  const header = new Uint8Array(13);
  const hv = new DataView(header.buffer);
  hv.setUint32(0, width);
  hv.setUint32(4, height);
  header[8] = 8; // bit depth
  header[9] = 6; // color type: RGBA
  const raw = new Uint8Array((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0; // filter: none
    raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1);
  }
  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflate(raw)),
    chunk('IEND', new Uint8Array(0)),
  ];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

// ------------------------------------------------------------------ shapes

/** The star of rating-graphics.ts (`STAR` path) as a polygon in its 24×24 box. */
const STAR_POINTS: readonly (readonly [number, number])[] = [
  [12, 1.8],
  [15.1, 8.4],
  [22.3, 9.3],
  [17, 14.3],
  [18.4, 21.4],
  [12, 17.9],
  [5.6, 21.4],
  [7, 14.3],
  [1.7, 9.3],
  [8.9, 8.4],
];

function insidePolygon(x: number, y: number, points: readonly (readonly [number, number])[]): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i] ?? [0, 0];
    const [xj, yj] = points[j] ?? [0, 0];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Color of a point in the graphic's own coordinates, or null when it is transparent. */
type Shader = (x: number, y: number) => Rgba | null;

interface Geometry {
  /** Graphic box in its own units (the SVG viewBox). */
  box: { width: number; height: number };
  /** Display height in CSS px (same as the SVG). */
  displayHeight: number;
  /** Display width when it does not follow the aspect ratio of the box (bars). */
  displayWidth?: number;
  shader: Shader;
}

function fillFor(index: number, value: number, max: number): 'on' | 'half' | 'off' {
  const parts = starParts(value, max);
  if (index < parts.full) return 'on';
  if (index < parts.full + parts.half) return 'half';
  return 'off';
}

function geometry(style: GraphicRatingStyle, rating: ResolvedRating, on: Rgba, off: Rgba): Geometry {
  const pick = (fill: 'on' | 'half' | 'off', x: number, center: number): Rgba =>
    fill === 'on' || (fill === 'half' && x < center) ? on : off;
  if (style === 'stars') {
    const step = 28; // 24 + 2 × gap, as in rating-graphics.ts
    return {
      box: { width: rating.max * step - 4, height: 24 },
      displayHeight: 12,
      shader: (x, y) => {
        const i = Math.floor(x / step);
        if (i < 0 || i >= rating.max) return null;
        const lx = x - i * step;
        if (!insidePolygon(lx, y, STAR_POINTS)) return null;
        return pick(fillFor(i, rating.value, rating.max), lx, 12);
      },
    };
  }
  if (style === 'dots') {
    return {
      box: { width: rating.max * 14 - 4, height: 10 },
      displayHeight: 8,
      shader: (x, y) => {
        const i = Math.floor(x / 14);
        if (i < 0 || i >= rating.max) return null;
        const cx = i * 14 + 5;
        if ((x - cx) ** 2 + (y - 5) ** 2 > 25) return null;
        return pick(fillFor(i, rating.value, rating.max), x, cx);
      },
    };
  }
  const pct = (rating.value / rating.max) * 100;
  return {
    box: { width: 100, height: 6 },
    displayHeight: 5,
    displayWidth: 60,
    shader: (x, y) => {
      // Rounded rectangle 100×6 with radius 3.
      const cx = Math.min(Math.max(x, 3), 97);
      if ((x - cx) ** 2 + (y - 3) ** 2 > 9) return null;
      return x < pct ? on : off;
    },
  };
}

/**
 * Renders a rating as a PNG. `scale` is pixels per CSS pixel (4 ≈ 384 dpi at display size).
 * The image carries no text: callers add the accessible description (alt text) themselves.
 */
export function ratingImage(
  rating: ResolvedRating,
  style: GraphicRatingStyle,
  colors: { on: string; off: string },
  deflate: Deflate,
  scale = 4,
): RatingImage {
  const g = geometry(style, rating, parseHexColor(colors.on), parseHexColor(colors.off));
  const displayWidth = g.displayWidth ?? (g.displayHeight * g.box.width) / g.box.height;
  const width = Math.max(1, Math.round(displayWidth * scale));
  const height = Math.max(1, Math.round(g.displayHeight * scale));
  const sx = g.box.width / width;
  const sy = g.box.height / height;
  const SS = 4; // 4×4 samples per pixel
  const rgba = new Uint8Array(width * height * 4);
  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      let r = 0;
      let gr = 0;
      let b = 0;
      let a = 0;
      for (let j = 0; j < SS; j++) {
        for (let i = 0; i < SS; i++) {
          const c = g.shader((px + (i + 0.5) / SS) * sx, (py + (j + 0.5) / SS) * sy);
          if (!c) continue;
          const alpha = c[3] / 255;
          r += c[0] * alpha;
          gr += c[1] * alpha;
          b += c[2] * alpha;
          a += alpha;
        }
      }
      const o = (py * width + px) * 4;
      if (a > 0) {
        rgba[o] = Math.round(r / a);
        rgba[o + 1] = Math.round(gr / a);
        rgba[o + 2] = Math.round(b / a);
        rgba[o + 3] = Math.round((a / (SS * SS)) * 255);
      }
    }
  }
  return {
    png: encodePng(width, height, rgba, deflate),
    width: Math.round(displayWidth * 100) / 100,
    height: g.displayHeight,
  };
}
