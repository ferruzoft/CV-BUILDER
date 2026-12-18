import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveInside } from '../../src/main/path-guard';

const root = resolve('/app/out/renderer');

describe('resolveInside', () => {
  it('serves index.html for the root path', () => {
    expect(resolveInside(root, '/')).toBe(join(root, 'index.html'));
  });

  it('resolves nested assets', () => {
    expect(resolveInside(root, '/assets/index-abc.js')).toBe(join(root, 'assets', 'index-abc.js'));
  });

  it('decodes percent-encoded names', () => {
    expect(resolveInside(root, '/fonts/Arimo%20Regular.ttf')).toBe(join(root, 'fonts', 'Arimo Regular.ttf'));
  });

  it.each([
    '/../secret.txt',
    '/assets/../../secret.txt',
    '/%2e%2e/secret.txt',
    '/..%2f..%2fsecret.txt',
    '/..\\..\\secret.txt',
    '/%E0%A4%A', // malformed escape
    '/file%00.js', // NUL byte
  ])('refuses %s', (requestPath) => {
    expect(resolveInside(root, requestPath)).toBeNull();
  });
});
