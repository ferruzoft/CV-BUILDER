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

/** Offset of the value at `path` in valid JSON; of the deepest part of the path that exists when it does not. */
export function offsetOf(text: string, path: JsonPath): number {
  let at = skipSpace(text, 0);
  for (const step of path) {
    const next = childAt(text, at, step);
    if (next === null) return at;
    at = next;
  }
  return at;
}

function keyIn(quoted: string): string {
  return quoted.includes('\\') ? (JSON.parse(quoted) as string) : quoted.slice(1, -1);
}

interface Child {
  key: string | number;
  start: number;
  end: number;
}

/** What the object or list at `at` holds, in order; nothing when it is another kind of value. */
function* children(text: string, at: number): Generator<Child> {
  const isObject = text[at] === '{';
  if (!isObject && text[at] !== '[') return;
  let i = skipSpace(text, at + 1);
  for (let index = 0; text[i] !== '}' && text[i] !== ']'; index += 1) {
    let [key, start]: [string | number, number] = [index, i];
    if (isObject) {
      const keyStop = closedStringEnd(text, i);
      key = keyIn(text.slice(i, keyStop));
      start = skipSpace(text, skipSpace(text, keyStop) + 1); // past the colon
    }
    const end = valueEnd(text, start);
    yield { key, start, end };
    i = text[end] === ',' ? skipSpace(text, end + 1) : end;
  }
}

function childAt(text: string, at: number, step: string | number): number | null {
  let found: number | null = null;
  for (const { key, start } of children(text, at)) {
    if (key === step) {
      found = start; // the last one counts, as in JSON.parse
      if (typeof key === 'number') break;
    }
  }
  return found;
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
