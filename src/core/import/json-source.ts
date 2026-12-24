/**
 * Where things are in a JSON text: the place of a syntax error, and the place of the value at a path. `JSON.parse`
 * gives the first only sometimes and the second never. Without recursion, and each reads the text a few times at most,
 * so a hostile file costs no more than its length.
 */

export type JsonPath = readonly (string | number)[];

const NUMBER = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
/** A piece of a string, up to the closing quote, a control character or a bad escape. */
// eslint-disable-next-line no-control-regex -- control characters are what JSON forbids inside a string
const STRING_BODY = /(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4})){0,1000}/y;

function run(pattern: RegExp, text: string, at: number): number {
  pattern.lastIndex = at;
  return pattern.test(text) ? pattern.lastIndex : at;
}

/** By character code: it runs several times per value of the file. */
function skipSpace(text: string, at: number): number {
  let end = at;
  for (;;) {
    const code = text.charCodeAt(end);
    if (code !== 0x20 && code !== 0x0a && code !== 0x0d && code !== 0x09) return end;
    end += 1;
  }
}

/** End of the string that starts at `at`, or the place of what is wrong with it as a negative number minus one. */
function stringEnd(text: string, at: number): number {
  const end = bodyEnd(text, at + 1);
  return text[end] === '"' ? end + 1 : -end - 1;
}

/** In pieces: one repetition over a very long string would use up the regular expression's stack. */
function bodyEnd(text: string, from: number): number {
  let at = from;
  for (;;) {
    const end = run(STRING_BODY, text, at);
    if (end === at) return end;
    at = end;
  }
}

/** End of the number, word or string at `at`; negative (minus one) at what is wrong. */
function scalarEnd(text: string, at: number): number {
  if (text[at] === '"') return stringEnd(text, at);
  for (const word of ['true', 'false', 'null']) if (text.startsWith(word, at)) return at + word.length;
  const end = run(NUMBER, text, at);
  return end > at ? end : -at - 1;
}

/** Offset of the first syntax error of `text`, or null when it is valid JSON. */
export function syntaxErrorAt(text: string): number | null {
  /** The open containers, `{` or `[`. */
  const open: string[] = [];
  let at = skipSpace(text, 0);
  for (;;) {
    // A value starts here.
    const char = text[at];
    if (char === '{' || char === '[') {
      const close = char === '{' ? '}' : ']';
      const first = skipSpace(text, at + 1);
      if (text[first] === close) {
        at = first + 1;
      } else {
        open.push(char);
        at = first;
        if (char === '[') continue;
        const value = keyEnd(text, at);
        if (value < 0) return -value - 1;
        at = value;
        continue;
      }
    } else {
      const end = scalarEnd(text, at);
      if (end < 0) return -end - 1;
      at = end;
    }
    // A value ended: close what ends with it, up to the next value.
    for (;;) {
      at = skipSpace(text, at);
      const inside = open.at(-1);
      if (inside === undefined) return at === text.length ? null : at;
      if (text[at] === (inside === '{' ? '}' : ']')) {
        open.pop();
        at += 1;
        continue;
      }
      if (text[at] !== ',') return at;
      at = skipSpace(text, at + 1);
      if (inside === '{') {
        const value = keyEnd(text, at);
        if (value < 0) return -value - 1;
        at = value;
      }
      break;
    }
  }
}

/** From a key to the start of its value; negative (minus one) at what is wrong. */
function keyEnd(text: string, at: number): number {
  if (text[at] !== '"') return -at - 1;
  const end = stringEnd(text, at);
  if (end < 0) return end;
  const colon = skipSpace(text, end);
  return text[colon] === ':' ? skipSpace(text, colon + 1) : -colon - 1;
}

const [QUOTE, OPEN_BRACE, CLOSE_BRACE, OPEN_BRACKET, CLOSE_BRACKET] = [0x22, 0x7b, 0x7d, 0x5b, 0x5d];

/** End of the string that starts at `at`, in valid JSON: at the first quotation mark that is not escaped. */
function closedStringEnd(text: string, at: number): number {
  let end = at;
  for (;;) {
    end = text.indexOf('"', end + 1);
    if (end === -1) return text.length;
    let backslashes = 0;
    while (text[end - 1 - backslashes] === '\\') backslashes += 1;
    if (backslashes % 2 === 0) return end + 1;
  }
}

/** Where what follows the value at `at` starts, in valid JSON. */
function valueEnd(text: string, at: number): number {
  if (text[at] === '"') return skipSpace(text, closedStringEnd(text, at));
  if (text[at] !== '{' && text[at] !== '[') return skipSpace(text, scalarEnd(text, at));
  let depth = 0;
  // By character code: this reads the whole file once per step of the way to its heaviest part.
  for (let i = at; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code === QUOTE) i = closedStringEnd(text, i) - 1;
    else if (code === OPEN_BRACE || code === OPEN_BRACKET) depth += 1;
    else if ((code === CLOSE_BRACE || code === CLOSE_BRACKET) && --depth === 0) return skipSpace(text, i + 1);
  }
  return text.length;
}

/**
 * Offset of the value at `path` in valid JSON, or of its key; of the deepest part of the path that exists when it does
 * not.
 */
export function offsetOf(text: string, path: JsonPath, of: 'value' | 'key' = 'value'): number {
  let at = skipSpace(text, 0);
  let entry = at;
  for (const step of path) {
    const next = childAt(text, at, step);
    if (next === null) return at;
    at = next.start;
    entry = next.entry;
  }
  return of === 'key' ? entry : at;
}

function keyIn(quoted: string): string {
  return quoted.includes('\\') ? (JSON.parse(quoted) as string) : quoted.slice(1, -1);
}

interface Child {
  key: string | number;
  /** Where it begins: at its key in an object, at the value in a list. */
  entry: number;
  /** Where its value begins, and where what follows it does. */
  start: number;
  end: number;
}

/** What the object or list at `at` holds, in order; nothing when it is another kind of value. */
function* children(text: string, at: number): Generator<Child> {
  const isObject = text[at] === '{';
  if (!isObject && text[at] !== '[') return;
  let i = skipSpace(text, at + 1);
  for (let index = 0; text[i] !== '}' && text[i] !== ']'; index += 1) {
    const entry = i;
    let [key, start]: [string | number, number] = [index, i];
    if (isObject) {
      const keyStop = closedStringEnd(text, i);
      key = keyIn(text.slice(i, keyStop));
      start = skipSpace(text, skipSpace(text, keyStop) + 1); // past the colon
    }
    const end = valueEnd(text, start);
    yield { key, entry, start, end };
    i = text[end] === ',' ? skipSpace(text, end + 1) : end;
  }
}

function childAt(text: string, at: number, step: string | number): Child | null {
  let found: Child | null = null;
  for (const child of children(text, at)) {
    if (child.key === step) {
      found = child; // the last one counts, as in JSON.parse
      if (typeof step === 'number') break;
    }
  }
  return found;
}

/** Deeper than any place of the formats the app reads (`sections → 3 → items → 2 → values → bullets → 1 → en`). */
const MAX_REPEATED_DEPTH = 10;
/** Longer than any key of those formats: what is under such a key was not imported anyway. */
const MAX_REPEATED_KEY = 100;
const NO_VALUE = /^(?:null|"\s*"|\[\s*\]|\{\s*\})$/;

export interface RepeatedKey {
  path: (string | number)[];
  /** The key of the first copy that is lost. */
  offset: number;
  /** How many copies are lost. */
  count: number;
}

/**
 * The keys written again in the same object of valid JSON, where only the last copy counts, in the order of the file.
 * Not the copies that lose nothing (empty, or the same as the last one), nor what is inside a lost copy or under a key
 * to `skip`.
 */
export function repeatedKeys(text: string, skip: (key: string) => boolean): RepeatedKey[] {
  const found: RepeatedKey[] = [];
  const lost: { start: number; end: number }[] = [];
  interface Open {
    /** Where the reading is: a key, or a position. */
    step: string | number;
    /** The keys of an object with their places; null in a list, and where repeated keys are not looked for. */
    seen: Map<string, number> | null;
    again: Map<string, number[]>;
  }
  const open: Open[] = [];
  /** How many of the open containers are inside one where nothing is looked for. */
  let quiet = 0;

  const valueOf = (key: number) => {
    const start = skipSpace(text, skipSpace(text, closedStringEnd(text, key)) + 1);
    return { start, end: valueEnd(text, start) };
  };
  const close = ({ seen, again }: Open) => {
    for (const [key, copies] of again) {
      const last = valueOf(seen?.get(key) ?? 0);
      const kept = text.slice(last.start, last.end).trimEnd();
      const gone = copies.filter((copy) => {
        const { start, end } = valueOf(copy);
        const value = text.slice(start, end).trimEnd();
        if (value === kept || NO_VALUE.test(value)) return false;
        lost.push({ start, end });
        return true;
      });
      const [offset] = gone;
      if (offset === undefined) continue;
      found.push({ path: [...open.map(({ step }) => step), key], offset, count: gone.length });
    }
  };

  let at = 0;
  while (at < text.length) {
    const char = text[at];
    const inside = open.at(-1);
    if (char === '"') {
      const end = closedStringEnd(text, at);
      if (inside?.seen && text[skipSpace(text, end)] === ':') {
        const key = keyIn(text.slice(at, end));
        const before = inside.seen.get(key);
        if (before !== undefined) {
          const copies = inside.again.get(key);
          if (copies) copies.push(before);
          else inside.again.set(key, [before]);
        }
        inside.seen.set(key, at);
        inside.step = key;
      }
      at = end;
      continue;
    }
    if (char === '{' || char === '[') {
      const under = inside?.step;
      const silent =
        quiet > 0 ||
        open.length >= MAX_REPEATED_DEPTH ||
        (typeof under === 'string' && (under.length > MAX_REPEATED_KEY || skip(under)));
      if (silent) quiet += 1;
      const isObject = char === '{';
      open.push({ step: isObject ? '' : 0, seen: isObject && !silent ? new Map() : null, again: new Map() });
    } else if (char === '}' || char === ']') {
      const closed = open.pop();
      if (quiet > 0) quiet -= 1;
      else if (closed && closed.again.size > 0) close(closed);
    } else if (char === ',' && typeof inside?.step === 'number') inside.step += 1;
    at += 1;
  }

  found.sort((a, b) => a.offset - b.offset);
  lost.sort((a, b) => a.start - b.start);
  let next = 0;
  let lostUntil = 0;
  return found.filter(({ offset }) => {
    for (let copy = lost[next]; copy !== undefined && copy.start <= offset; copy = lost[(next += 1)]) {
      lostUntil = Math.max(lostUntil, copy.end);
    }
    return offset >= lostUntil;
  });
}

/** How far into the file the heaviest part is looked for: enough for `sections → 3 → items → 2 → values → summary`. */
const MAX_HEAVY_DEPTH = 6;

/**
 * The way to the part that holds most of valid JSON, where it is, and its length; an empty path when no part holds
 * half of it. With a repeated key it is not always where {@link offsetOf} would find it.
 */
export function heaviestPart(text: string): { path: (string | number)[]; offset: number; length: number } {
  const path: (string | number)[] = [];
  let at = skipSpace(text, 0);
  let length = text.length;
  while (path.length < MAX_HEAVY_DEPTH) {
    let heaviest: Child | null = null;
    for (const child of children(text, at)) {
      if (heaviest === null || child.end - child.start > heaviest.end - heaviest.start) heaviest = child;
    }
    if (heaviest === null || (heaviest.end - heaviest.start) * 2 < length) break;
    path.push(heaviest.key);
    at = heaviest.start;
    length = heaviest.end - heaviest.start;
  }
  return { path, offset: at, length };
}

/** Longest piece of a line that is shown. */
export const MAX_EXCERPT = 120;

export interface TextPlace {
  /** Both from 1, as text editors count. */
  line: number;
  column: number;
  /** The line, without the space around it; only the part near the place when it is long. */
  excerpt: string;
}

export function placeAt(text: string, offset: number): TextPlace {
  const breakBefore = (char: string) => (offset === 0 ? -1 : text.lastIndexOf(char, offset - 1));
  const start = Math.max(breakBefore('\n'), breakBefore('\r')) + 1;
  let line = 1;
  for (let i = 0; i < start; i += 1) {
    const char = text.charCodeAt(i);
    if (char === 10 || (char === 13 && text.charCodeAt(i + 1) !== 10)) line += 1;
  }
  const from = Math.max(start, offset - MAX_EXCERPT / 2);
  const piece = text.slice(from, from + MAX_EXCERPT).split(/[\r\n]/, 1)[0] ?? '';
  return { line, column: offset - start + 1, excerpt: piece.trim() };
}
