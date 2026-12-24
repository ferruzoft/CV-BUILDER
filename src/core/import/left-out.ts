/**
 * What an accepted file had that did not reach the CV (ADR 0042): keys that a seed or a JSON Resume does not have, the
 * ones the app has no place for, values it could not read, and what is written twice, where JSON keeps the last. The
 * same key in many entries is told once, counted.
 */
import { z } from 'zod';
import { isRecord } from '../util/text';
import { offsetOf, repeatedKeys, type JsonPath, type RepeatedKey } from './json-source';
import { UNREADABLE_CODES, type LeftOutCode } from './problem-codes';
import { MAX_PROBLEMS, MAX_WORD, placeOf, steps, word, type Located } from './problems';
import { similarKey } from './similar-key';

export interface LeftOut extends Located {
  code: LeftOutCode;
}

export interface LeftOutList {
  /** In the order of the file. */
  items: LeftOut[];
  /** All of them, also those not in the list. */
  count: number;
}

/**
 * For a key the schema knows, whether what it holds is left out all the same. `name` is the way to it without the
 * positions in lists (`skills.keywords`), and `beside` the group it is in.
 */
export type LeftOutRule = (
  name: string,
  value: unknown,
  beside: Readonly<Record<string, unknown>>,
) => Exclude<LeftOutCode, 'unknown' | 'similar' | 'repeated'> | null;

/** A format that takes keys it does not know. The app's own refuses them (ADR 0040). */
export interface OpenFormat {
  schema: z.ZodType;
  rule: LeftOutRule;
  /** The groups that speak of the file and not of the CV, where an unknown key is no loss. */
  aside?: ReadonlySet<string>;
}

/** Notes people keep in the file for themselves (`$comment`, `_note`, `//`), and `$schema`. */
const OWN_NOTE = /^(?:\$|_|\/\/)/;

interface Unused {
  code: Exclude<LeftOutCode, 'similar' | 'repeated'>;
  path: JsonPath;
  value: unknown;
  count: number;
  /** The keys that could go there instead: known, and not in the file yet. */
  free: () => string[];
}

export function leftOut(json: unknown, text: string, format?: OpenFormat): LeftOutList {
  const { unused, unknown } =
    format === undefined
      ? { unused: new Map<string, Unused>(), unknown: new Set<string>() }
      : unusedKeys(json, format);
  const repeated = new Map<string, RepeatedKey>();
  for (const { path, offset, count } of repeatedKeys(text, (key) => OWN_NOTE.test(key))) {
    const names = path.filter((step) => typeof step === 'string');
    if (OWN_NOTE.test(names.at(-1) ?? '')) continue;
    // Inside something that is not in the CV, or is not about it, there is nothing more to say.
    const upTo = names.map((_, i) => names.slice(0, i + 1).join('.'));
    if (upTo.some((name) => unknown.has(name) || format?.aside?.has(name))) continue;
    const name = names.join('.');
    const same = repeated.get(name);
    if (same === undefined) repeated.set(name, { path, offset, count });
    else same.count += count;
  }

  const tell = (code: LeftOutCode, path: JsonPath, params: Located['params'], offset: number) => ({
    offset,
    item: { code, params, where: steps(json, path), ...placeOf(text, offset) },
  });
  const told = [
    // Both are already in the order of the file: `JSON.parse` keeps it, and so does a map.
    ...[...unused.values()].slice(0, MAX_PROBLEMS).map(({ code, path, value, count, free }) => {
      const key = String(path.at(-1));
      if (isUnreadable(code)) {
        return tell(code, path, { value: word(value), count }, offsetOf(text, path));
      }
      const similar = code === 'unknown' && key.length <= MAX_WORD ? similarKey(key, free()) : null;
      const params = { value: word(key), count, ...(similar === null ? {} : { similar }) };
      return tell(similar === null ? code : 'similar', path, params, offsetOf(text, path, 'key'));
    }),
    ...[...repeated.values()]
      .slice(0, MAX_PROBLEMS)
      .map(({ path, offset, count }) => tell('repeated', path, { value: word(path.at(-1)), count }, offset)),
  ];
  told.sort((a, b) => a.offset - b.offset);
  return {
    items: told.slice(0, MAX_PROBLEMS).map(({ item }) => item),
    count: unused.size + repeated.size,
  };
}

/** The keys with something in them that the CV did not get, each once, and the names of those the format does not have. */
function unusedKeys(
  json: unknown,
  { schema, rule, aside }: OpenFormat,
): { unused: Map<string, Unused>; unknown: Set<string> } {
  const unused = new Map<string, Unused>();
  const unknown = new Set<string>();
  const visit = (type: z.ZodType, value: unknown, path: JsonPath, name: string): void => {
    const inner = unwrapped(type);
    if (inner instanceof z.ZodArray && Array.isArray(value)) {
      value.forEach((entry, i) => {
        visit(inner.element as z.ZodType, entry, [...path, i], name);
      });
      return;
    }
    if (!(inner instanceof z.ZodObject) || !isRecord(value)) return;
    const shape = inner.shape as Record<string, z.ZodType>;
    const free = () => Object.keys(shape).filter((key) => !Object.hasOwn(value, key) || isEmpty(value[key]));
    for (const [key, held] of Object.entries(value)) {
      const known = Object.hasOwn(shape, key) ? shape[key] : undefined;
      if (isEmpty(held)) continue;
      if (known === undefined && (OWN_NOTE.test(key) || aside?.has(name) || saysNothing(key, held))) continue;
      const at = [...path, key];
      const full = name === '' ? key : `${name}.${key}`;
      const code = known === undefined ? 'unknown' : rule(full, held, value);
      if (code === null) {
        if (known !== undefined) visit(known, held, at, full);
        continue;
      }
      if (code === 'unknown') unknown.add(full);
      // By what is said of it. An unreadable value is told by itself: the message says what it is, and another one has
      // to be fixed too.
      const id = [code, full, isUnreadable(code) ? word(held) : ''].join('\n');
      const same = unused.get(id);
      if (same) same.count += 1;
      else unused.set(id, { code, path: at, value: held, count: 1, free });
    }
  };
  visit(schema, json, [], '');
  return { unused, unknown };
}

function unwrapped(type: z.ZodType): z.ZodType {
  let inner = type;
  while (inner instanceof z.ZodOptional || inner instanceof z.ZodNullable || inner instanceof z.ZodDefault) {
    inner = inner.unwrap() as z.ZodType;
  }
  return inner;
}

const isUnreadable = (code: LeftOutCode) => (UNREADABLE_CODES as readonly string[]).includes(code);

/** Nothing is lost with it. */
function isEmpty(value: unknown): boolean {
  if (value === null || (typeof value === 'string' && value.trim() === '')) return true;
  return typeof value === 'object' && Object.keys(value).length === 0;
}

/** Copied from a skill to an entry of another kind, which is visible anyway. */
function saysNothing(key: string, value: unknown): boolean {
  return key === 'visible' && value === true;
}
