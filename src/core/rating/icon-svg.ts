/**
 * Turns an untrusted, single-colour SVG file into the shapes of a rating icon (ADR 0024).
 *
 * Only filled shapes are kept (`path`, `rect`, `circle`, `ellipse`, `polygon`, `polyline`), with the
 * transforms, fill and fill rule they inherit; they are rewritten as plain M/L/C/Z path data in a box
 * 24 units high. Everything else — scripts, styles, links, images, text, gradients, `use`, filters —
 * never reaches the output, because nothing is copied: the output is generated from numbers.
 *
 * Pure: a small tag reader instead of a DOM, so it runs in the main process and in tests.
 */
import {
  bounds,
  IDENTITY,
  multiply,
  parsePath,
  parseTransform,
  PathError,
  serializePath,
  transformSegments,
  MAX_SEGMENTS,
  type Matrix,
  type Segment,
} from './svg-path';

export const ICON_HEIGHT = 24;
/** Wider or taller icons would not read as a row of units. */
export const MAX_ICON_ASPECT = 4;
export const MAX_SVG_CHARS = 512 * 1024;
export const MAX_ICON_SHAPES = 400;
/** Normalized coordinates stay within ±this (the box is 24 high): beyond it, nothing an icon needs. */
export const MAX_ICON_COORDINATE = 1000;

export interface IconShape {
  /** Absolute M/L/C/Z path data in the icon's box (0 0 width 24). */
  d: string;
  evenOdd: boolean;
}

export interface IconGeometry {
  width: number;
  shapes: IconShape[];
}

export type IconSvgError =
  | 'notSvg' // not an SVG document
  | 'noShapes' // nothing to draw
  | 'strokesOnly' // only outlines (stroke, no fill): an outline icon set
  | 'tooComplex'
  | 'badPath' // path data or a transform that cannot be read
  | 'aspect'; // far wider than tall, or the reverse

export class IconSvgException extends Error {
  constructor(
    readonly reason: IconSvgError,
    message: string,
  ) {
    super(message);
    this.name = 'IconSvgException';
  }
}

/** Subtrees that are never painted directly (definitions, metadata, text and embedded content). */
const SKIPPED = new Set([
  'defs',
  'clippath',
  'mask',
  'symbol',
  'pattern',
  'marker',
  'lineargradient',
  'radialgradient',
  'filter',
  'style',
  'script',
  'title',
  'desc',
  'metadata',
  'foreignobject',
  'text',
  'image',
  'use',
  'switch',
  'svg', // a nested svg (the root is handled separately)
]);
// `a` and `g` are groups: their shapes are kept, the link is not (nothing is copied).
const SHAPES = new Set(['path', 'rect', 'circle', 'ellipse', 'polygon', 'polyline']);

interface Paint {
  /** 'none' when the element is not filled. */
  fill: string;
  fillRule: string;
  stroke: string;
  hidden: boolean;
  matrix: Matrix;
}

type Attributes = Map<string, string>;

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decode(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_m, e: string) => {
    if (e.startsWith('#x') || e.startsWith('#X'))
      return String.fromCodePoint(parseInt(e.slice(2), 16) % 0x110000);
    if (e.startsWith('#')) return String.fromCodePoint(parseInt(e.slice(1), 10) % 0x110000);
    return ENTITIES[e.toLowerCase()] ?? '';
  });
}

const ATTRIBUTE = /([A-Za-z_][\w.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

function attributes(text: string): Attributes {
  const out: Attributes = new Map();
  for (const m of text.matchAll(ATTRIBUTE)) {
    const name = (m[1] ?? '').toLowerCase().replace(/^.*:/, '');
    out.set(name, decode(m[2] ?? m[3] ?? ''));
  }
  return out;
}

/** `fill:none; fill-rule:evenodd` → map. */
function declarations(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const part of text.split(';')) {
    const i = part.indexOf(':');
    if (i < 0) continue;
    out.set(
      part.slice(0, i).trim().toLowerCase(),
      part
        .slice(i + 1)
        .replace(/!important/i, '')
        .trim(),
    );
  }
  return out;
}

/**
 * Removes every `open … close` block in one pass (indexOf, so linear even on hostile text); an unclosed
 * block removes the rest. `seen` receives each block's content.
 */
function stripBlocks(text: string, open: string, close: string, seen?: (inner: string) => void): string {
  let out = '';
  let pos = 0;
  for (;;) {
    const start = text.indexOf(open, pos);
    if (start < 0) return out + text.slice(pos);
    out += text.slice(pos, start);
    const end = text.indexOf(close, start + open.length);
    if (end < 0) return out;
    seen?.(text.slice(start + open.length, end));
    pos = end + close.length;
  }
}

/** The `<!DOCTYPE …>` declaration, with an internal subset in brackets; linear like stripBlocks. */
function stripDoctype(text: string): string {
  const start = text.search(/<!doctype/i);
  if (start < 0) return text;
  const bracket = text.indexOf('[', start);
  const gt = text.indexOf('>', start);
  if (gt < 0) return text.slice(0, start);
  if (bracket < 0 || bracket > gt) return text.slice(0, start) + text.slice(gt + 1);
  const end = text.indexOf(']', bracket);
  const after = end < 0 ? -1 : text.indexOf('>', end);
  return after < 0 ? text.slice(0, start) : text.slice(0, start) + text.slice(after + 1);
}

/** `<style>` elements removed from the text, their content handed to `seen`. Case-insensitive, linear. */
function stripStyles(text: string, seen: (css: string) => void): string {
  // ASCII lowercasing keeps every index; text where it would not (rare letters) is searched as it is.
  const lowered = text.toLowerCase();
  const lower = lowered.length === text.length ? lowered : text;
  let out = '';
  let pos = 0;
  for (;;) {
    const start = lower.indexOf('<style', pos);
    if (start < 0) return out + text.slice(pos);
    out += text.slice(pos, start);
    const gt = lower.indexOf('>', start);
    if (gt < 0) return out;
    if (lower[gt - 1] === '/') {
      pos = gt + 1; // <style/>
      continue;
    }
    const end = lower.indexOf('</style', gt);
    if (end < 0) return out;
    seen(text.slice(gt + 1, end));
    const close = lower.indexOf('>', end);
    if (close < 0) return out;
    pos = close + 1;
  }
}

/** Class rules of embedded style sheets (`.cls-1{fill:none}`), which drawing programs write. Nothing else. */
function classRules(css: string): Map<string, Map<string, string>> {
  const rules = new Map<string, Map<string, string>>();
  // CDATA markers go (their content stays), then comments.
  const clean = stripBlocks(css.split('<![CDATA[').join('').split(']]>').join(''), '/*', '*/');
  let pos = 0;
  for (;;) {
    const open = clean.indexOf('{', pos);
    if (open < 0) break;
    const close = clean.indexOf('}', open + 1);
    if (close < 0) break;
    const props = declarations(clean.slice(open + 1, close));
    for (const selector of clean.slice(pos, open).split(',')) {
      const name = /^\s*\.([\w-]+)\s*$/.exec(selector)?.[1];
      if (name === undefined) continue;
      const merged = rules.get(name) ?? new Map<string, string>();
      for (const [k, v] of props) merged.set(k, v);
      rules.set(name, merged);
    }
    pos = close + 1;
  }
  return rules;
}

function length(value: string | undefined): number | null {
  if (value === undefined) return null;
  const m = /^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*(px)?\s*$/i.exec(value);
  return m ? Number(m[1]) : null;
}

function numbers(value: string): number[] {
  return [...value.matchAll(/[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi)].map((m) => Number(m[0]));
}

/** Path data for a basic shape, or null when it has no area. */
function shapePath(tag: string, a: Attributes): string | null {
  const n = (name: string) => length(a.get(name)) ?? 0;
  switch (tag) {
    case 'path':
      return a.get('d') ?? null;
    case 'rect': {
      const [x, y, w, h] = [n('x'), n('y'), n('width'), n('height')];
      if (w <= 0 || h <= 0) return null;
      let rx = length(a.get('rx'));
      let ry = length(a.get('ry'));
      rx ??= ry ?? 0;
      ry ??= rx;
      rx = Math.min(Math.max(rx, 0), w / 2);
      ry = Math.min(Math.max(ry, 0), h / 2);
      if (rx === 0 || ry === 0) return `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
      return (
        `M${x + rx} ${y}H${x + w - rx}A${rx} ${ry} 0 0 1 ${x + w} ${y + ry}V${y + h - ry}` +
        `A${rx} ${ry} 0 0 1 ${x + w - rx} ${y + h}H${x + rx}A${rx} ${ry} 0 0 1 ${x} ${y + h - ry}` +
        `V${y + ry}A${rx} ${ry} 0 0 1 ${x + rx} ${y}Z`
      );
    }
    case 'circle':
    case 'ellipse': {
      const [cx, cy] = [n('cx'), n('cy')];
      const rx = tag === 'circle' ? n('r') : n('rx');
      const ry = tag === 'circle' ? n('r') : n('ry');
      if (rx <= 0 || ry <= 0) return null;
      return `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z`;
    }
    default: {
      // polygon, polyline: filled the same way (a polyline's fill closes it implicitly)
      const p = numbers(a.get('points') ?? '');
      if (p.length < 6) return null;
      const pairs: string[] = [];
      for (let i = 0; i + 1 < p.length; i += 2) pairs.push(`${String(p[i])} ${String(p[i + 1])}`);
      return `M${pairs.join('L')}Z`;
    }
  }
}

function inherit(parent: Paint, a: Attributes, classes: Map<string, Map<string, string>>): Paint {
  // Presentation attributes < class rules < style attribute (CSS cascade, simplified).
  const props = new Map<string, string>();
  for (const key of ['fill', 'fill-rule', 'stroke', 'display', 'visibility', 'opacity', 'fill-opacity']) {
    const v = a.get(key);
    if (v !== undefined) props.set(key, v.trim());
  }
  for (const name of (a.get('class') ?? '').split(/\s+/)) {
    for (const [k, v] of classes.get(name) ?? []) props.set(k, v);
  }
  for (const [k, v] of declarations(a.get('style') ?? '')) props.set(k, v);

  const opacity = (key: string) => {
    const v = props.get(key);
    return v !== undefined && Number(v) === 0;
  };
  const fill = props.get('fill');
  const transform = a.get('transform');
  return {
    fill: opacity('fill-opacity') ? 'none' : (fill ?? parent.fill).toLowerCase(),
    fillRule: (props.get('fill-rule') ?? parent.fillRule).toLowerCase(),
    stroke: (props.get('stroke') ?? parent.stroke).toLowerCase(),
    hidden:
      parent.hidden ||
      props.get('display') === 'none' ||
      props.get('visibility') === 'hidden' ||
      opacity('opacity'),
    matrix: transform === undefined ? parent.matrix : multiply(parent.matrix, parseTransform(transform)),
  };
}

interface Found {
  segments: Segment[];
  evenOdd: boolean;
}

/**
 * Reads an SVG file's text and returns its filled shapes normalized to a box 24 units high.
 * Throws IconSvgException with a reason the interface can explain.
 */
export function iconFromSvg(text: string): IconGeometry {
  if (text.length > MAX_SVG_CHARS) throw new IconSvgException('tooComplex', 'The SVG file is too large.');
  // Every pass below is linear: a hostile file must not freeze the app (found in review).
  const source = stripDoctype(stripBlocks(stripBlocks(text, '<!--', '-->'), '<?', '?>'));
  // Class rules from <style> elements, read before the shapes they style.
  let css = '';
  const withoutStyles = stripStyles(source, (inner) => {
    css += `${inner}\n`;
  });
  const classes = classRules(css);
  const body = stripBlocks(withoutStyles, '<![CDATA[', ']]>');

  const TAG = /<\s*(\/)?\s*([A-Za-z_][\w.:-]*)((?:\s+[^\s=>/]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/)?\s*>/g;
  const stack: { tag: string; paint: Paint }[] = [];
  let skipDepth = 0;
  let root: Attributes | null = null;
  const found: Found[] = [];
  let stroked = 0;
  let segmentCount = 0;

  try {
    for (const m of body.matchAll(TAG)) {
      const closing = m[1] === '/';
      const tag = (m[2] ?? '').toLowerCase().replace(/^.*:/, '');
      const selfClosing = m[4] === '/';
      if (closing) {
        const top = stack.pop();
        if (top && top.tag !== tag) throw new IconSvgException('notSvg', 'The SVG file is not well formed.');
        if (skipDepth > 0) skipDepth--;
        continue;
      }
      const a = attributes(m[3] ?? '');
      if (root === null) {
        if (tag !== 'svg') throw new IconSvgException('notSvg', 'The file is not an SVG image.');
        root = a;
        const paint: Paint = {
          fill: 'black',
          fillRule: 'nonzero',
          stroke: 'none',
          hidden: false,
          matrix: IDENTITY,
        };
        const own = inherit(paint, new Map([...a].filter(([k]) => k !== 'transform')), classes);
        if (!selfClosing) stack.push({ tag, paint: own });
        continue;
      }
      const parent = stack.at(-1)?.paint;
      if (parent === undefined) break; // content after the root element
      if (skipDepth > 0 || SKIPPED.has(tag)) {
        if (!selfClosing) {
          stack.push({ tag, paint: parent });
          skipDepth++;
        }
        continue;
      }
      const paint = inherit(parent, a, classes);
      if (!selfClosing) stack.push({ tag, paint });
      if (!SHAPES.has(tag) || paint.hidden) continue;
      const d = shapePath(tag, a);
      if (d === null) continue;
      if (paint.fill === 'none' || paint.fill === 'transparent') {
        if (paint.stroke !== 'none') stroked++;
        continue;
      }
      const segments = transformSegments(parsePath(d), paint.matrix);
      segmentCount += segments.length;
      if (segmentCount > MAX_SEGMENTS || found.length >= MAX_ICON_SHAPES) {
        throw new IconSvgException('tooComplex', 'The icon has too many shapes.');
      }
      if (segments.some((s) => s.type !== 'M' && s.type !== 'Z')) {
        found.push({ segments, evenOdd: paint.fillRule === 'evenodd' });
      }
    }
  } catch (error) {
    if (error instanceof PathError) {
      throw new IconSvgException(error.reason === 'tooComplex' ? 'tooComplex' : 'badPath', error.message);
    }
    throw error;
  }
  if (root === null) throw new IconSvgException('notSvg', 'The file is not an SVG image.');
  if (found.length === 0) {
    throw stroked > 0
      ? new IconSvgException('strokesOnly', 'The icon is drawn with outlines only; a filled icon is needed.')
      : new IconSvgException('noShapes', 'The SVG file has no shapes to draw.');
  }

  // The drawing box: the viewBox, else width × height, else the shapes' own bounds.
  const all = found.flatMap((f) => f.segments);
  const vb = numbers(root.get('viewbox') ?? '');
  let box: { x: number; y: number; w: number; h: number } | null = null;
  if (vb.length === 4 && (vb[2] ?? 0) > 0 && (vb[3] ?? 0) > 0) {
    box = { x: vb[0] ?? 0, y: vb[1] ?? 0, w: vb[2] ?? 0, h: vb[3] ?? 0 };
  } else {
    const w = length(root.get('width'));
    const h = length(root.get('height'));
    if (w !== null && h !== null && w > 0 && h > 0) box = { x: 0, y: 0, w, h };
  }
  if (box === null) {
    const b = bounds(all);
    if (b === null || b.maxX <= b.minX || b.maxY <= b.minY) {
      throw new IconSvgException('noShapes', 'The SVG file has no shapes to draw.');
    }
    box = { x: b.minX, y: b.minY, w: b.maxX - b.minX, h: b.maxY - b.minY };
  }
  const aspect = box.w / box.h;
  if (aspect > MAX_ICON_ASPECT || aspect < 1 / MAX_ICON_ASPECT) {
    throw new IconSvgException('aspect', 'The icon is much wider than tall, or the reverse.');
  }
  const b = bounds(all);
  if (
    b === null ||
    b.maxX <= box.x ||
    b.minX >= box.x + box.w ||
    b.maxY <= box.y ||
    b.minY >= box.y + box.h
  ) {
    throw new IconSvgException('noShapes', 'The shapes lie outside the drawing area.');
  }
  const scale = ICON_HEIGHT / box.h;
  const normalize: Matrix = [scale, 0, 0, scale, -box.x * scale, -box.y * scale];
  const shapes = found.map((f) => ({
    segments: transformSegments(f.segments, normalize),
    evenOdd: f.evenOdd,
  }));
  const far = bounds(shapes.flatMap((f) => f.segments));
  if (far && Math.max(-far.minX, -far.minY, far.maxX, far.maxY) > MAX_ICON_COORDINATE) {
    throw new IconSvgException('badPath', 'The shapes reach far outside the drawing area.');
  }
  return {
    width: Math.round(box.w * scale * 100) / 100,
    shapes: shapes.map((f) => ({ d: serializePath(f.segments), evenOdd: f.evenOdd })),
  };
}
