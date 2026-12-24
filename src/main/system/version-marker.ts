/**
 * Which versions of CV Builder have opened this data (ADR 0038), so the first start of another one can say that the
 * CVs are still there. Kept in `<userData>/versions.json`; the installer and the portable share that folder. Pure
 * Node (no Electron) so it is unit-tested with temp folders.
 */
import { access, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { atomicWriteFile, toPrettyJson } from '../storage/atomic-write';

export interface VersionChange {
  /** The version that opened the data before; null when it was one that left no record (0.1.1 and earlier). */
  from: string | null;
  to: string;
  /** `older`: the data was last opened by a newer version than this one. */
  kind: 'updated' | 'older';
}

const VERSION = /^\d{1,4}\.\d{1,4}\.\d{1,4}(?:-[\w.]{1,40})?$/;
const MAX_SEEN = 100;

/** Compares `x.y.z`; a pre-release (`1.0.0-beta`) comes before its release. Negative when `a` is older. */
export function compareVersions(a: string, b: string): number {
  const parse = (v: string) => {
    const [core = '', ...pre] = v.split('-');
    return { parts: core.split('.').map(Number), pre: pre.join('-') };
  };
  const [x, y] = [parse(a), parse(b)];
  for (let i = 0; i < 3; i++) {
    const difference = (x.parts[i] ?? 0) - (y.parts[i] ?? 0);
    if (difference !== 0) return difference;
  }
  if (x.pre === y.pre) return 0;
  if (x.pre === '') return 1;
  if (y.pre === '') return -1;
  return x.pre < y.pre ? -1 : 1;
}

/** Lenient, like the preferences: a missing or damaged file is no record. */
async function readRecord(file: string): Promise<{ last: string | null; seen: string[] }> {
  try {
    const raw = JSON.parse(await readFile(file, 'utf8')) as { last?: unknown; seen?: unknown } | null;
    const valid = (v: unknown): v is string => typeof v === 'string' && VERSION.test(v);
    return {
      last: valid(raw?.last) ? raw.last : null,
      seen: Array.isArray(raw?.seen) ? raw.seen.filter(valid).slice(-MAX_SEEN) : [],
    };
  } catch {
    return { last: null, seen: [] };
  }
}

/**
 * Records that `current` opened the data, and returns what to tell the person: null when this version has opened it
 * before (also when two versions take turns, the portable and the installed one) or when there is no CV yet.
 */
export async function noteVersion(userData: string, current: string): Promise<VersionChange | null> {
  const file = join(userData, 'versions.json');
  const { last, seen } = await readRecord(file);
  if (last !== current || !seen.includes(current)) {
    const next = { last: current, seen: [...seen.filter((v) => v !== current), current].slice(-MAX_SEEN) };
    // Not being able to write it only means saying it again next time.
    await atomicWriteFile(file, toPrettyJson(next)).catch(() => undefined);
  }
  if (seen.includes(current)) return null;
  const hasCv = await access(join(userData, 'data', 'cv.json')).then(
    () => true,
    () => false,
  );
  if (!hasCv) return null;
  return {
    from: last,
    to: current,
    kind: last !== null && compareVersions(current, last) < 0 ? 'older' : 'updated',
  };
}
