import { isAbsolute, join, normalize, relative } from 'node:path';

/**
 * Resolves a URL path inside `root`, refusing anything that escapes it
 * (`..`, absolute paths, other drives on Windows, malformed escapes).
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
  const target = normalize(join(root, trimmed === '' ? 'index.html' : trimmed));
  const rel = relative(root, target);
  if (rel === '' || rel.startsWith('..') || isAbsolute(rel)) return null;
  return target;
}
