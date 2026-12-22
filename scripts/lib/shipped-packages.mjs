/**
 * The npm packages that ship inside the app. Every runtime library is a devDependency bundled by Vite
 * (ADR 0015), so package.json cannot say which ones ship: they are the packages the app's source imports
 * (src/, tests excluded) plus their dependency closure in package-lock.json. Electron itself is the runtime
 * and is reported separately.
 *
 * Used by `check:compat` (audit and licence rule) and by `scripts/third-party-notices.mjs`.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Bare package names imported by the files under `dir`. */
export function importedPackages(dir, found = new Set()) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) importedPackages(path, found);
    // Test files (also those next to the code, *.test.ts) are never shipped.
    else if (/\.(ts|tsx|mts|cts|js|mjs)$/.test(entry.name) && !/\.test\.[cm]?[jt]sx?$/.test(entry.name)) {
      const text = readFileSync(path, 'utf8');
      for (const m of text.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"./][^'"]*)['"]/g)) {
        const spec = m[1];
        if (spec.startsWith('node:')) continue;
        const parts = spec.split('/');
        found.add(spec.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0]);
      }
    }
  }
  return found;
}

/**
 * Packages in the closure, sorted by name. `optional: true` (the conservative audit) also follows optional
 * dependencies, such as pdf.js's native canvas for Node, which the bundled renderer never loads.
 * `types: false` drops type-only packages (`@types/*`, `undici-types`), which ship no code.
 *
 * @returns {{ name: string, path: string, version: string, license: string }[]}
 */
export function shippedPackages(root, { optional = true, types = true } = {}) {
  const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8')).packages ?? {};
  const imported = [...importedPackages(join(root, 'src'))].filter((n) => n !== 'electron');
  const queue = imported.map((n) => `node_modules/${n}`);
  const seen = new Map();
  while (queue.length > 0) {
    const key = queue.pop();
    if (seen.has(key) || !lock[key]) continue;
    const name = key.slice(key.lastIndexOf('node_modules/') + 'node_modules/'.length);
    seen.set(key, {
      name,
      path: key,
      version: String(lock[key].version ?? ''),
      license: String(lock[key].license ?? 'UNKNOWN'),
    });
    const deps = { ...lock[key].dependencies, ...(optional ? lock[key].optionalDependencies : {}) };
    for (const dep of Object.keys(deps)) {
      // npm's resolution: nearest node_modules walking up from the dependent package.
      let base = key;
      let resolved = null;
      for (;;) {
        const candidate = `${base}/node_modules/${dep}`;
        if (lock[candidate]) {
          resolved = candidate;
          break;
        }
        const cut = base.lastIndexOf('/node_modules/');
        if (cut < 0) break;
        base = base.slice(0, cut);
      }
      queue.push(resolved ?? `node_modules/${dep}`);
    }
  }
  return (
    [...seen.values()]
      .filter((p) => types || !(p.name.startsWith('@types/') || p.name === 'undici-types'))
      // Code-point order, not the machine's locale: the notices file must be identical on every computer.
      .sort((a, b) => byCodePoint(a.name, b.name) || byCodePoint(a.path, b.path))
  );
}

function byCodePoint(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Licences the project accepts in what it ships (SPDX ids). */
export const ALLOWED_LICENSES = new Set([
  'MIT',
  'ISC',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'Apache-2.0',
  '0BSD',
  'Zlib',
  'OFL-1.1',
  'Unlicense',
  'CC0-1.0',
]);

/**
 * Whether an SPDX expression is acceptable: "A OR B" needs one allowed side, "A AND B" needs both.
 * One pair of parentheses around the whole expression is accepted ("(MIT OR GPL-3.0-or-later)"); anything
 * nested ("(A OR B) AND C") is refused, so a person reviews it instead of a guess letting copyleft through.
 */
export function licenseAllowed(expression) {
  const unwrapped = expression.trim().replace(/^\((.*)\)$/, '$1');
  if (/[()]/.test(unwrapped)) return false;
  return unwrapped
    .split(/\s+OR\s+/)
    .some((alternative) => alternative.split(/\s+AND\s+/).every((id) => ALLOWED_LICENSES.has(id.trim())));
}
