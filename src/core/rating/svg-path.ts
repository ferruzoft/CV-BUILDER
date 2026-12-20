/**
 * SVG path data, reduced to what a renderer needs: absolute move-to, line-to, cubic Bézier and close
 * (ADR 0024). Every other command (H, V, S, Q, T, A, relative forms) is converted on the way in, so a
 * transform can be applied by mapping points and the rasterizer only flattens cubics.
 *
 * Pure: no DOM. The input is untrusted (it comes from SVG files the user picked).
 */

export type Point = readonly [number, number];

export type Segment =
  | { readonly type: 'M'; readonly to: Point }
  | { readonly type: 'L'; readonly to: Point }
  | { readonly type: 'C'; readonly c1: Point; readonly c2: Point; readonly to: Point }
  | { readonly type: 'Z' };

/** Affine matrix [a b c d e f]: x' = a·x + c·y + e, y' = b·x + d·y + f (SVG's `matrix()`). */
export type Matrix = readonly [number, number, number, number, number, number];

export const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

/** More segments than any icon needs; a guard against hostile files. */
export const MAX_SEGMENTS = 6000;

export class PathError extends Error {
  constructor(
    readonly reason: 'syntax' | 'tooComplex',
    message: string,
  ) {
    super(message);
    this.name = 'PathError';
  }
}

const NUMBER = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y;
const SEPARATORS = /[\s,]*/y;
const COMMANDS = 'MmLlHhVvCcSsQqTtAaZz';

class Reader {
  private pos = 0;
  constructor(private readonly text: string) {}

  private skip(): void {
    SEPARATORS.lastIndex = this.pos;
    SEPARATORS.exec(this.text);
    this.pos = SEPARATORS.lastIndex;
  }

  done(): boolean {
    this.skip();
    return this.pos >= this.text.length;
  }

  /** The next command letter, or null when the next token is not one. */
  command(): string | null {
    this.skip();
    const c = this.text[this.pos];
    if (c !== undefined && COMMANDS.includes(c)) {
      this.pos++;
      return c;
    }
    return null;
  }

  atNumber(): boolean {
    this.skip();
    NUMBER.lastIndex = this.pos;
    return NUMBER.test(this.text);
  }

  number(): number {
    this.skip();
    NUMBER.lastIndex = this.pos;
    const match = NUMBER.exec(this.text);
    if (!match) throw new PathError('syntax', `Expected a number at ${String(this.pos)}.`);
    this.pos = NUMBER.lastIndex;
    const n = Number(match[0]);
    if (!Number.isFinite(n)) throw new PathError('syntax', `Number out of range at ${String(this.pos)}.`);
    return n;
  }

  /** Arc flags may be written without separators ("a1 1 0 011 1"). */
  flag(): boolean {
    this.skip();
    const c = this.text[this.pos];
    if (c !== '0' && c !== '1') throw new PathError('syntax', `Expected an arc flag at ${String(this.pos)}.`);
    this.pos++;
    return c === '1';
  }
}

const add = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1]];
const lerp = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const reflect = (p: Point, about: Point): Point => [2 * about[0] - p[0], 2 * about[1] - p[1]];

/** Cubic Béziers for an elliptical arc (SVG 1.1 implementation notes F.6.5–F.6.6). */
export function arcToCubics(
  p0: Point,
  rxIn: number,
  ryIn: number,
  angleDeg: number,
  largeArc: boolean,
  sweep: boolean,
  p1: Point,
): Segment[] {
  if (p0[0] === p1[0] && p0[1] === p1[1]) return [];
  let rx = Math.abs(rxIn);
  let ry = Math.abs(ryIn);
  if (rx === 0 || ry === 0) return [{ type: 'L', to: p1 }];
  const phi = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(phi);
  const sin = Math.sin(phi);
  const dx2 = (p0[0] - p1[0]) / 2;
  const dy2 = (p0[1] - p1[1]) / 2;
  const x1p = cos * dx2 + sin * dy2;
  const y1p = -sin * dx2 + cos * dy2;
  const lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  if (lambda > 1) {
    const s = Math.sqrt(lambda);
    rx *= s;
    ry *= s;
  }
  const num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p;
  const den = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
  const coef = (largeArc !== sweep ? 1 : -1) * Math.sqrt(Math.max(0, num / den));
  const cxp = (coef * rx * y1p) / ry;
  const cyp = (-coef * ry * x1p) / rx;
  const cx = cos * cxp - sin * cyp + (p0[0] + p1[0]) / 2;
  const cy = sin * cxp + cos * cyp + (p0[1] + p1[1]) / 2;
  const angle = (ux: number, uy: number, vx: number, vy: number) =>
    Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const ux = (x1p - cxp) / rx;
  const uy = (y1p - cyp) / ry;
  const theta1 = angle(1, 0, ux, uy);
  let delta = angle(ux, uy, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
  if (!sweep && delta > 0) delta -= 2 * Math.PI;
  if (sweep && delta < 0) delta += 2 * Math.PI;
  const n = Math.max(1, Math.ceil(Math.abs(delta) / (Math.PI / 2) - 1e-9));
  const step = delta / n;
  const t = (4 / 3) * Math.tan(step / 4);
  const map = (u: number, v: number): Point => [
    cx + rx * u * cos - ry * v * sin,
    cy + rx * u * sin + ry * v * cos,
  ];
  const out: Segment[] = [];
  for (let i = 0; i < n; i++) {
    const a1 = theta1 + i * step;
    const a2 = a1 + step;
    const [c1, s1, c2, s2] = [Math.cos(a1), Math.sin(a1), Math.cos(a2), Math.sin(a2)];
    out.push({
      type: 'C',
      c1: map(c1 - t * s1, s1 + t * c1),
      c2: map(c2 + t * s2, s2 - t * c2),
      to: i === n - 1 ? p1 : map(c2, s2),
    });
  }
  return out;
}

/** Parses path data into absolute M/L/C/Z segments. Throws PathError on bad syntax or too many segments. */
export function parsePath(d: string): Segment[] {
  const r = new Reader(d);
  const out: Segment[] = [];
  let current: Point = [0, 0];
  let start: Point = [0, 0];
  let lastCubic: Point | null = null; // second control point of the previous C/S
  let lastQuad: Point | null = null; // control point of the previous Q/T
  let command: string | null = null;
  const push = (s: Segment) => {
    out.push(s);
    if (out.length > MAX_SEGMENTS) throw new PathError('tooComplex', 'The path has too many segments.');
  };
  const pt = (relative: boolean): Point => {
    const x = r.number();
    const y = r.number();
    return relative ? add(current, [x, y]) : [x, y];
  };

  while (!r.done()) {
    const next = r.command();
    if (next !== null) command = next;
    else if (command === null || command === 'Z' || command === 'z' || !r.atNumber()) {
      throw new PathError('syntax', 'Path data must start with a command.');
    }
    const c: string = command;
    const rel = c === c.toLowerCase();
    let cubic: Point | null = null;
    let quad: Point | null = null;
    switch (c.toUpperCase()) {
      case 'M': {
        current = pt(rel);
        start = current;
        push({ type: 'M', to: current });
        command = rel ? 'l' : 'L'; // further pairs are line-tos
        break;
      }
      case 'L':
        current = pt(rel);
        push({ type: 'L', to: current });
        break;
      case 'H': {
        const x = r.number();
        current = [rel ? current[0] + x : x, current[1]];
        push({ type: 'L', to: current });
        break;
      }
      case 'V': {
        const y = r.number();
        current = [current[0], rel ? current[1] + y : y];
        push({ type: 'L', to: current });
        break;
      }
      case 'C': {
        const c1 = pt(rel);
        const c2 = pt(rel);
        const to = pt(rel);
        push({ type: 'C', c1, c2, to });
        current = to;
        cubic = c2;
        break;
      }
      case 'S': {
        const c1 = lastCubic ? reflect(lastCubic, current) : current;
        const c2 = pt(rel);
        const to = pt(rel);
        push({ type: 'C', c1, c2, to });
        current = to;
        cubic = c2;
        break;
      }
      case 'Q': {
        const q = pt(rel);
        const to = pt(rel);
        push({ type: 'C', c1: lerp(current, q, 2 / 3), c2: lerp(to, q, 2 / 3), to });
        current = to;
        quad = q;
        break;
      }
      case 'T': {
        const q: Point = lastQuad ? reflect(lastQuad, current) : current;
        const to = pt(rel);
        push({ type: 'C', c1: lerp(current, q, 2 / 3), c2: lerp(to, q, 2 / 3), to });
        current = to;
        quad = q;
        break;
      }
      case 'A': {
        const rx = r.number();
        const ry = r.number();
        const angle = r.number();
        const large = r.flag();
        const sweep = r.flag();
        const to = pt(rel);
        for (const s of arcToCubics(current, rx, ry, angle, large, sweep, to)) push(s);
        current = to;
        break;
      }
      case 'Z':
        push({ type: 'Z' });
        current = start;
        break;
    }
    lastCubic = cubic;
    lastQuad = quad;
  }
  return out;
}

// ------------------------------------------------------------------ transforms

export function multiply(m: Matrix, n: Matrix): Matrix {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

export function applyMatrix(m: Matrix, p: Point): Point {
  return [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];
}

const TRANSFORM = /\s*(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)\s*,?/y;

/** Parses an SVG `transform` attribute. Throws PathError when it is not one. */
export function parseTransform(text: string): Matrix {
  let m: Matrix = IDENTITY;
  TRANSFORM.lastIndex = 0;
  let pos = 0;
  while (pos < text.length && text.slice(pos).trim() !== '') {
    TRANSFORM.lastIndex = pos;
    const match = TRANSFORM.exec(text);
    if (!match) throw new PathError('syntax', `Unsupported transform "${text}".`);
    pos = TRANSFORM.lastIndex;
    const args: number[] = [];
    const r = new Reader(match[2] ?? '');
    while (!r.done()) args.push(r.number());
    const [a = 0, b, c, d, e, f] = args;
    const rad = (deg: number) => (deg * Math.PI) / 180;
    let t: Matrix;
    switch (match[1]) {
      case 'matrix':
        if (args.length !== 6) throw new PathError('syntax', 'matrix() takes six numbers.');
        t = [a, b ?? 0, c ?? 0, d ?? 0, e ?? 0, f ?? 0];
        break;
      case 'translate':
        t = [1, 0, 0, 1, a, b ?? 0];
        break;
      case 'scale':
        t = [a, 0, 0, b ?? a, 0, 0];
        break;
      case 'rotate': {
        const [cos, sin] = [Math.cos(rad(a)), Math.sin(rad(a))];
        const [cx, cy] = [b ?? 0, c ?? 0];
        t = multiply(multiply([1, 0, 0, 1, cx, cy], [cos, sin, -sin, cos, 0, 0]), [1, 0, 0, 1, -cx, -cy]);
        break;
      }
      case 'skewX':
        t = [1, 0, Math.tan(rad(a)), 1, 0, 0];
        break;
      default: // skewY
        t = [1, Math.tan(rad(a)), 0, 1, 0, 0];
    }
    m = multiply(m, t);
  }
  if (m.some((v) => !Number.isFinite(v))) throw new PathError('syntax', 'Transform out of range.');
  return m;
}

export function transformSegments(segments: readonly Segment[], m: Matrix): Segment[] {
  return segments.map((s) => {
    switch (s.type) {
      case 'M':
      case 'L':
        return { type: s.type, to: applyMatrix(m, s.to) };
      case 'C':
        return { type: 'C', c1: applyMatrix(m, s.c1), c2: applyMatrix(m, s.c2), to: applyMatrix(m, s.to) };
      case 'Z':
        return s;
    }
  });
}

/** Bounding box of every point, control points included (a slight overestimate for curves). */
export function bounds(
  segments: readonly Segment[],
): { minX: number; minY: number; maxX: number; maxY: number } | null {
  let box: { minX: number; minY: number; maxX: number; maxY: number } | null = null;
  const see = (p: Point) => {
    box = box
      ? {
          minX: Math.min(box.minX, p[0]),
          minY: Math.min(box.minY, p[1]),
          maxX: Math.max(box.maxX, p[0]),
          maxY: Math.max(box.maxY, p[1]),
        }
      : { minX: p[0], minY: p[1], maxX: p[0], maxY: p[1] };
  };
  for (const s of segments) {
    if (s.type === 'C') {
      see(s.c1);
      see(s.c2);
    }
    if (s.type !== 'Z') see(s.to);
  }
  return box;
}

function num(v: number): string {
  const r = Math.round(v * 100) / 100;
  return Object.is(r, -0) ? '0' : String(r);
}

/** Path data with only `M`, `L`, `C`, `Z`, numbers rounded to 0.01. */
export function serializePath(segments: readonly Segment[]): string {
  return segments
    .map((s) => {
      switch (s.type) {
        case 'M':
        case 'L':
          return `${s.type}${num(s.to[0])} ${num(s.to[1])}`;
        case 'C':
          return `C${[s.c1, s.c2, s.to].map((p) => `${num(p[0])} ${num(p[1])}`).join(' ')}`;
        case 'Z':
          return 'Z';
      }
    })
    .join('');
}

// ------------------------------------------------------------------ flattening

/**
 * Closed polygons (one per subpath) approximating the path, for filling. `tolerance` is the longest
 * straight piece a curve is cut into, in path units.
 */
export function flatten(segments: readonly Segment[], tolerance = 0.2): Point[][] {
  const polygons: Point[][] = [];
  let current: Point[] = [];
  let last: Point = [0, 0];
  const close = () => {
    if (current.length >= 3) polygons.push(current);
    current = [];
  };
  for (const s of segments) {
    switch (s.type) {
      case 'M':
        close();
        current = [s.to];
        last = s.to;
        break;
      case 'L':
        if (current.length === 0) current.push(last);
        current.push(s.to);
        last = s.to;
        break;
      case 'C': {
        if (current.length === 0) current.push(last);
        const length =
          Math.hypot(s.c1[0] - last[0], s.c1[1] - last[1]) +
          Math.hypot(s.c2[0] - s.c1[0], s.c2[1] - s.c1[1]) +
          Math.hypot(s.to[0] - s.c2[0], s.to[1] - s.c2[1]);
        const n = Math.min(64, Math.max(1, Math.ceil(length / tolerance)));
        const p0 = last;
        for (let i = 1; i <= n; i++) {
          const t = i / n;
          const u = 1 - t;
          const w0 = u * u * u;
          const w1 = 3 * u * u * t;
          const w2 = 3 * u * t * t;
          const w3 = t * t * t;
          current.push([
            w0 * p0[0] + w1 * s.c1[0] + w2 * s.c2[0] + w3 * s.to[0],
            w0 * p0[1] + w1 * s.c1[1] + w2 * s.c2[1] + w3 * s.to[1],
          ]);
        }
        last = s.to;
        break;
      }
      case 'Z': {
        const first = current[0];
        close();
        if (first) last = first;
        break;
      }
    }
  }
  close();
  return polygons;
}
