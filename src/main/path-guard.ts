import { realpath } from 'node:fs/promises';
import { extname, isAbsolute, join, normalize, relative } from 'node:path';

/**
 * Windows device names (`CON`, `NUL`, `COM1`…, with any extension) and names ending in a dot or a space, which
 * Windows trims: either can make a path mean something other than the file it names (SA-20261223-14).
 */
const RISKY_SEGMENT = /^(?:con|prn|aux|nul|conin\$|conout\$|com[0-9¹²³]|lpt[0-9¹²³])(?:\.[^/\\]*)?$|[. ]$/i;

/**
 * Resolves a URL path inside `root`, refusing anything that escapes it
 * (`..`, absolute paths, other drives on Windows, malformed escapes, device names).
 * Returns null when the request must be refused.
 */
export function resolveInside(root: string, requestPath: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(requestPath);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;
  const trimmed = decoded.replace(/^[/\\]+/, '');
  if (trimmed.split(/[/\\]/).some((segment) => RISKY_SEGMENT.test(segment))) return null;
  const target = normalize(join(root, trimmed === '' ? 'index.html' : trimmed));
  const rel = relative(root, target);
  if (rel === '' || rel.startsWith('..') || isAbsolute(rel)) return null;
  return target;
}

/**
 * Like {@link resolveInside}, then follows links: the real file must still be inside the real root, so a link or
 * junction placed in the folder cannot serve a file from elsewhere. Null when refused or missing.
 */
export async function resolveInsideReal(root: string, requestPath: string): Promise<string | null> {
  const target = resolveInside(root, requestPath);
  if (target === null) return null;
  try {
    const [realRoot, realTarget] = await Promise.all([realpath(root), realpath(target)]);
    const rel = relative(realRoot, realTarget);
    if (rel === '' || rel.startsWith('..') || isAbsolute(rel)) return null;
    return target;
  } catch {
    return null;
  }
}

/** The font routes of `app://` serve font files only — not the folder's licences, metadata or anything else. */
export function isFontFile(filePath: string): boolean {
  return /^\.(?:ttf|otf)$/i.test(extname(filePath));
}
