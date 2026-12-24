/** SA-20261223-12: every window is built from the one baseline (ADR 0005, 0025), so none can be weaker. */
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const MAIN = resolve(__dirname, '../../src/main');

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    return entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts') ? [path] : [];
  });
}

/** The options object passed to each `new BrowserWindow(…)`, up to its matching parenthesis. */
function windowOptions(source: string): string[] {
  const found: string[] = [];
  for (
    let at = source.indexOf('new BrowserWindow(');
    at !== -1;
    at = source.indexOf('new BrowserWindow(', at + 1)
  ) {
    let depth = 0;
    let end = at + 'new BrowserWindow'.length;
    for (; end < source.length; end++) {
      if (source[end] === '(') depth++;
      else if (source[end] === ')' && --depth === 0) break;
    }
    found.push(source.slice(at, end + 1));
  }
  return found;
}

describe('windows', () => {
  const windows = sources(MAIN).flatMap((file) =>
    windowOptions(readFileSync(file, 'utf8')).map((options) => ({ file, options })),
  );

  it('there are windows to check (main, preview, manual, print)', () => {
    expect(windows.length).toBeGreaterThanOrEqual(4);
  });

  it.each(windows.map((w) => [w.file.slice(MAIN.length + 1), w.options] as const))(
    '%s builds its webPreferences from secureWebPreferences()',
    (_file, options) => {
      expect(options).toMatch(/webPreferences:\s*(\{\s*\.\.\.)?secureWebPreferences\(/);
      expect(options).not.toMatch(
        /sandbox:\s*false|contextIsolation:\s*false|nodeIntegration:\s*true|webSecurity:\s*false/,
      );
    },
  );
});
