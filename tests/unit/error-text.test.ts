/** SA-20261223-09: errors shown to the person never carry an absolute path. */
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { describeError, withoutPaths } from '../../src/main/error-text';

describe('withoutPaths', () => {
  it.each([
    [
      "ENOENT: no such file or directory, open 'C:\\Users\\someone\\AppData\\Roaming\\CV Builder\\data\\cv.json'",
      "ENOENT: no such file or directory, open 'cv.json'",
    ],
    [
      "EACCES: permission denied, open '/home/someone/.config/CV Builder/data/cv.json'",
      "EACCES: permission denied, open 'cv.json'",
    ],
    ['Cannot write C:/Users/someone/Desktop/CV.pdf now', 'Cannot write CV.pdf now'],
    ['Share \\\\server\\share\\folder\\CV.docx is offline', 'Share CV.docx is offline'],
    ['Folder /Users/someone/Library/fonts/arimo is broken', 'Folder arimo is broken'],
    [
      'Cannot write C:\\Users\\Jo Ann Example\\AppData\\Roaming\\CV Builder\\data\\cv.json now',
      'Cannot write cv.json now',
    ],
    // SA-20261223-30: a quote in a folder name does not end the path.
    [
      "EPERM: operation not permitted, rename 'C:\\Users\\Jo O'Example\\data\\cv.tmp' -> 'C:\\Users\\Jo O' Example\\data\\cv.json'",
      "EPERM: operation not permitted, rename 'cv.tmp' -> 'cv.json'",
    ],
    [
      "EACCES: permission denied, open '/home/jo o'example/data/cv.json'",
      "EACCES: permission denied, open 'cv.json'",
    ],
    ['Nested more than 32 levels deep', 'Nested more than 32 levels deep'],
    ['Use a hex color like #1f3a68 (and/or a token)', 'Use a hex color like #1f3a68 (and/or a token)'],
  ])('%s', (message, expected) => {
    expect(withoutPaths(message)).toBe(expected);
  });

  it('describes non-Error values too', () => {
    expect(describeError('plain C:\\x\\y.txt')).toBe('plain y.txt');
    expect(describeError(new Error("open '/a/b/c.json'"))).toBe("open 'c.json'");
  });
});

describe('main never returns a raw error message', () => {
  const MAIN = resolve(__dirname, '../../src/main');
  const files = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory()
        ? files(join(dir, e.name))
        : e.name.endsWith('.ts') && e.name !== 'error-text.ts'
          ? [join(dir, e.name)]
          : [],
    );

  it.each(files(MAIN).map((f) => [f.slice(MAIN.length + 1), f] as const))('%s', (_name, file) => {
    const source = readFileSync(file, 'utf8');
    expect(source).not.toMatch(/(\w+) instanceof Error\s*\?\s*\1\.message\s*:\s*String\(\1\)/);
  });
});
