/**
 * What is wrong with a file that could not be imported, in a form the window can say in the person's language: the
 * kind of problem, the names on the way to it, and the line where it is (ADR 0040). Pure: main builds it from the
 * text it has just read.
 */
import type { z } from 'zod';
import { LIST_PER_LANGUAGE, MAX_DOCUMENT_BYTES, PER_LANGUAGE } from '../model/schema';
import { clipText } from '../util/text';
import { heaviestPart, offsetOf, placeAt, syntaxErrorAt, type JsonPath } from './json-source';
import type { ProblemCode, ProblemParams } from './problem-codes';

/** Problems told at once: enough to work with, few enough to read. The rest are only counted. */
export const MAX_PROBLEMS = 10;
/** Longest name or value taken from the file into a message. */
export const MAX_WORD = 60;
/** Longest list of the values that are allowed. */
const MAX_OPTIONS = 500;
/** Files larger than this are not read to find what weighs most in them. */
export const MAX_EXPLAINED_BYTES = 10 * 1024 * 1024;

/** Kinds of JSON value, as the messages name them. */
export const VALUE_KINDS = ['text', 'number', 'boolean', 'list', 'object', 'null'] as const;
export type ValueKind = (typeof VALUE_KINDS)[number];

/** One step on the way to the problem: a key, or the position in a list (from 1) with the name of what is there. */
export interface ProblemStep {
  key: string | number;
  name?: string;
}

/** Something to tell about a file, with its place in it. */
export interface Located {
  params: ProblemParams;
  where: ProblemStep[];
  /** The place in the file: both from 1, as text editors count. Absent when the problem is not in the file's text. */
  line?: number;
  column?: number;
  /** The line itself, or the part of it near the place. */
  excerpt?: string;
}

export interface ImportProblem extends Located {
  code: ProblemCode;
}

export interface ImportProblems {
  problems: ImportProblem[];
  /** All of them, also those not in the list. */
  problemCount: number;
}

export const NO_PROBLEMS: ImportProblems = { problems: [], problemCount: 0 };

const only = (problem: ImportProblem): ImportProblems => ({ problems: [problem], problemCount: 1 });

/** The file is not JSON: only the first error is certain, since it hides whatever comes after it. */
export function syntaxProblem(text: string): ImportProblems {
  const here = (code: ProblemCode, at: number) => only({ code, where: [], params: {}, ...placeOf(text, at) });
  // Windows also calls "Unicode" a format with two bytes a letter: read as UTF-8, every other one is a zero.
  if (text.slice(0, 200).includes('\0')) return here('encoding', 0);
  const start = /[^ \t\n\r]/.exec(text)?.index ?? text.length;
  if (start < text.length && !'{['.includes(text[start] ?? '')) return here('textBefore', start);
  const at = syntaxErrorAt(text) ?? text.length;
  if (at < text.length && syntaxErrorAt(text.slice(0, at)) === null) return here('textAfter', at);
  return here(syntaxCode(text, at), at);
}

/** The usual slips of someone who edits JSON by hand, told apart by what is at the error and before it. */
function syntaxCode(text: string, at: number): ProblemCode {
  const char = text[at];
  if (char === undefined) return 'truncated';
  // Only inside a string: anywhere else they are just space.
  if (char === '\n' || char === '\r') return 'lineBreak';
  if (char < ' ') return 'tab';
  if (char === '\\') return 'backslash';
  if ("'‘’“”«»`".includes(char)) return 'quotes';
  if (char === '/' || char === '#') return 'comment';
  let before = at - 1;
  while (before >= 0 && ' \t\n\r'.includes(text[before] ?? '')) before -= 1;
  const last = text[before] ?? '';
  if ((char === '}' || char === ']') && last === ',') return 'extraComma';
  if ('"{['.includes(char) && /["}\]\w]/.test(last)) return 'missingComma';
  // `"He said "hello" to me"`: the text ended at the quotation mark inside it.
  if (last === '"' && /[\p{L}\p{N}]/u.test(char)) return 'innerQuote';
  return 'syntax';
}

const megabytes = (bytes: number, round: (x: number) => number) => round((bytes / 1024 / 1024) * 10) / 10;

/** The file, or the project made from it, weighs more than the app takes. `text` is the file, when it was read. */
export function sizeProblem(bytes: number, text: string | null = null): ImportProblems {
  // Rounded away from each other, so the two numbers are never the same.
  const params = { size: megabytes(bytes, Math.ceil), max: megabytes(MAX_DOCUMENT_BYTES, Math.floor) };
  if (text !== null && text.length <= MAX_EXPLAINED_BYTES && syntaxErrorAt(text) === null) {
    const { path, offset, length } = heaviestPart(text);
    if (path.length > 0) {
      const json: unknown = JSON.parse(text);
      return only({
        code: 'tooLargeHere',
        params: { ...params, percent: Math.min(99, Math.round((length / text.length) * 100)) },
        where: steps(json, path),
        ...placeOf(text, offset),
      });
    }
  }
  return only({ code: 'tooLarge', where: [], params });
}

/** `schemaVersion` is missing or is not a version, so there is no telling what the file is. */
export function versionProblem(text: string): ImportProblems {
  return only({
    code: 'version',
    where: [],
    params: {},
    ...placeOf(text, offsetOf(text, ['schemaVersion'])),
  });
}

export function newerVersionProblem(text: string, found: number, max: number): ImportProblems {
  const where = [{ key: 'schemaVersion' }];
  const place = placeOf(text, offsetOf(text, ['schemaVersion']));
  return only({ code: 'newerVersion', where, params: { found, max }, ...place });
}

/** The file holds a list, a text or a number where a project is an object. */
export function notObjectProblem(text: string, json: unknown): ImportProblems {
  const params = { expected: 'object', found: kindOf(json) };
  return only({ code: 'type', where: [], params, ...placeOf(text, offsetOf(text, [])) });
}

/**
 * The problems the schema found in `json`, which is what the file's `text` says. When it is a project made from the
 * file, and not written like it, `home` tells where the file has what is at a path: a part of it, or nothing.
 */
export function schemaProblems(
  issues: readonly z.core.$ZodIssue[],
  json: unknown,
  text: string,
  home?: (path: JsonPath) => JsonPath,
): ImportProblems {
  const told = worthTelling(issues, json);
  const found = told.slice(0, MAX_PROBLEMS).map((issue) => {
    const { code, params = {}, at } = describe(issue, json);
    const path = home === undefined ? at : home(at);
    if (home !== undefined && path.length === 0) return { offset: 0, problem: { code, params, where: [] } };
    const where = home === undefined ? steps(json, at) : path.map((key) => ({ key }));
    const offset = offsetOf(text, path);
    return { offset, problem: { code, params, where, ...placeOf(text, offset) } };
  });
  // From the top of the file to the bottom, as the person will go through it.
  found.sort((a, b) => a.offset - b.offset);
  return { problems: found.map(({ problem }) => problem), problemCount: told.length };
}

/** The issues to explain: each mistake once, and none about what the app added to the file. */
function worthTelling(issues: readonly z.core.$ZodIssue[], json: unknown): z.core.$ZodIssue[] {
  const told: z.core.$ZodIssue[] = [];
  for (const issue of issues) {
    const path = issue.path as JsonPath;
    if (path.length > 0 && valueAt(json, path.slice(0, -1)) === undefined) continue;
    const before = told.at(-1);
    const value = valueAt(json, path);
    // An empty identifier breaks two rules: it is empty, and it has no valid first letter.
    if (value === '' && before?.path.join() === path.join()) continue;
    // A group where a text or a group of languages goes: what is wrong is inside.
    const inside =
      issue.code === 'invalid_union' && kindOf(value) === 'object' ? issue.errors.at(-1) : undefined;
    if (inside === undefined) told.push(issue);
    else for (const deeper of inside) told.push({ ...deeper, path: [...issue.path, ...deeper.path] });
  }
  return told;
}

interface Described {
  code: ProblemCode;
  params?: ProblemParams;
  at: JsonPath;
}

function describe(issue: z.core.$ZodIssue, json: unknown): Described {
  const at = issue.path.map((step) => (typeof step === 'number' ? step : String(step)));
  const value = valueAt(json, at);
  const missing: Described = { code: 'missing', params: { value: word(at.at(-1) ?? '') }, at };
  const wrongKind = (expected: ValueKind): Described => ({
    code: 'type',
    params: { expected, found: kindOf(value) },
    at,
  });
  switch (issue.code) {
    case 'invalid_type':
      if (value === undefined) return missing;
      if (issue.message === PER_LANGUAGE && typeof value === 'string') return { code: 'perLanguage', at };
      if (issue.message === LIST_PER_LANGUAGE && ['text', 'list'].includes(kindOf(value))) {
        return { code: 'listPerLanguage', at };
      }
      if (typeof value === 'number' && !Number.isFinite(value)) break; // `1e999`
      if (issue.expected === 'int' && typeof value === 'number') {
        return { code: 'whole', params: { value }, at };
      }
      return wrongKind(kindExpected(issue.expected));
    case 'invalid_union':
      // Only a property's value has two shapes: a text, or a text per language.
      return value === undefined ? missing : wrongKind('text');
    case 'invalid_value':
      if (value === undefined) return missing;
      if (typeof value === 'object') return wrongKind('text');
      return {
        code: 'option',
        params: { value: word(value), options: clipText(issue.values.map(String).join(', '), MAX_OPTIONS) },
        at,
      };
    case 'invalid_key':
      return { code: 'locale', params: { value: word(at.at(-1) ?? '') }, at };
    case 'invalid_format': {
      const code = issue.message.includes('yyyy')
        ? at.at(-1) === 'end'
          ? 'endDate' // where `null` means that it has not ended
          : 'date'
        : issue.message.includes('locale')
          ? 'locale'
          : 'id';
      return { code, params: { value: word(value) }, at };
    }
    case 'unrecognized_keys':
      return {
        code: 'unknownKey',
        params: { value: issue.keys.slice(0, 5).map(word).join(', ') },
        at: [...at, issue.keys[0] ?? ''],
      };
    case 'too_big':
    case 'too_small':
      return { ...outOfRange(issue, value), at };
    case 'custom': {
      const { problem, ...params } = (issue.params ?? {}) as { problem?: ProblemCode } & ProblemParams;
      if (problem === undefined) break;
      const count = typeof value === 'object' && value !== null ? Object.keys(value).length : 0;
      return { code: problem, params: { count, ...params }, at };
    }
  }
  return { code: 'other', params: { value: clipText(issue.message, 200) }, at };
}

function outOfRange(
  issue: z.core.$ZodIssueTooBig | z.core.$ZodIssueTooSmall,
  value: unknown,
): Omit<Described, 'at'> {
  if (issue.code === 'too_big') {
    const max = Number(issue.maximum);
    if (Array.isArray(value)) return { code: 'tooMany', params: { count: value.length, max } };
    if (typeof value === 'string') return { code: 'tooLong', params: { count: value.length, max } };
    return { code: 'tooHigh', params: { value: word(value), max } };
  }
  if (Array.isArray(value)) return { code: 'tooFew' };
  if (typeof value === 'string') return { code: 'empty' };
  return { code: 'tooLow', params: { value: word(value), min: Number(issue.minimum) } };
}

function valueAt(json: unknown, path: JsonPath): unknown {
  let value = json;
  for (const step of path) {
    if (typeof value !== 'object' || value === null || !Object.hasOwn(value, step)) return undefined;
    value = (value as Record<string | number, unknown>)[step];
  }
  return value;
}

function kindOf(value: unknown): ValueKind {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'list';
  if (typeof value === 'object') return 'object';
  return typeof value === 'number' ? 'number' : typeof value === 'boolean' ? 'boolean' : 'text';
}

function kindExpected(expected: string): ValueKind {
  if (expected === 'array') return 'list';
  if (expected === 'object' || expected === 'record') return 'object';
  return expected === 'number' || expected === 'int' ? 'number' : expected === 'boolean' ? 'boolean' : 'text';
}

/** A value of the file inside a message: one line, and not all of a long one. Never what a list or a group holds. */
export function word(value: unknown): string {
  const text =
    typeof value === 'string'
      ? clipText(value, MAX_WORD * 4)
      : typeof value === 'object' && value !== null
        ? kindOf(value)
        : String(value);
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length > MAX_WORD ? `${clipText(line, MAX_WORD - 1)}…` : line;
}

/** Keys that name an entry in any of the formats, the most telling first. */
const NAMING_KEYS = [
  'title',
  'name',
  'label',
  'role',
  'position',
  'company',
  'institution',
  'organization',
  'language',
  'id',
];

function nameOf(value: unknown): string | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  for (const key of NAMING_KEYS) {
    if (!Object.hasOwn(value, key)) continue;
    const name = (value as Record<string, unknown>)[key];
    const text: unknown = typeof name === 'object' && name !== null ? Object.values(name)[0] : name;
    if (typeof text === 'string' && text.trim() !== '') return word(text);
  }
  return undefined;
}

export function steps(json: unknown, path: JsonPath): ProblemStep[] {
  return path.map((step, i) => {
    if (typeof step === 'string') return { key: word(step) };
    const name = nameOf(valueAt(json, path.slice(0, i + 1)));
    return { key: step + 1, ...(name === undefined ? {} : { name }) };
  });
}

/** The place, without the line when it only has brackets: they say nothing. */
export function placeOf(text: string, offset: number): Pick<Located, 'line' | 'column' | 'excerpt'> {
  const { line, column, excerpt } = placeAt(text, offset);
  return { line, column, ...(/[^\s{}[\],]/.test(excerpt) ? { excerpt } : {}) };
}
