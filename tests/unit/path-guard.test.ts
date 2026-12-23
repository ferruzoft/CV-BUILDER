import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isFontFile, resolveInside, resolveInsideReal } from '../../src/main/path-guard';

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
    // Windows device names and names Windows trims (SA-20261223-14)
    '/CON',
    '/fonts/nul.ttf',
    '/aux.txt',
    '/assets/COM1',
    '/LPT9.js',
    '/conin$',
    '/fonts/Regular.ttf.',
    '/fonts/Regular.ttf ',
  ])('refuses %s', (requestPath) => {
    expect(resolveInside(root, requestPath)).toBeNull();
  });

  it('still serves ordinary names that start like a device', () => {
    expect(resolveInside(root, '/fonts/console.ttf')).toBe(join(root, 'fonts', 'console.ttf'));
    expect(resolveInside(root, '/fonts/com10.ttf')).toBe(join(root, 'fonts', 'com10.ttf'));
  });
});

describe('isFontFile (SA-20261223-14)', () => {
  it.each(['Regular.ttf', 'Bold.OTF'])('allows %s', (name) => {
    expect(isFontFile(join(root, name))).toBe(true);
  });
  it.each(['font.json', 'OFL.txt', 'index.html', 'evil.svg', 'Regular.ttf.html'])('refuses %s', (name) => {
    expect(isFontFile(join(root, name))).toBe(false);
  });
});

describe('resolveInsideReal: links inside the root (SA-20261223-14)', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'cv-guard-'));
    mkdirSync(join(dir, 'root', 'fonts'), { recursive: true });
    mkdirSync(join(dir, 'outside'));
    writeFileSync(join(dir, 'root', 'fonts', 'Regular.ttf'), 'font');
    writeFileSync(join(dir, 'outside', 'secret.ttf'), 'secret');
    // A directory junction needs no special rights on Windows (a symlink elsewhere).
    symlinkSync(join(dir, 'outside'), join(dir, 'root', 'escape'), 'junction');
  });
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('serves a real file inside the root', async () => {
    expect(await resolveInsideReal(join(dir, 'root'), '/fonts/Regular.ttf')).toBe(
      join(dir, 'root', 'fonts', 'Regular.ttf'),
    );
  });

  it('refuses a file reached through a link that leads outside', async () => {
    expect(resolveInside(join(dir, 'root'), '/escape/secret.ttf')).not.toBeNull();
    expect(await resolveInsideReal(join(dir, 'root'), '/escape/secret.ttf')).toBeNull();
  });

  it('refuses a file that does not exist', async () => {
    expect(await resolveInsideReal(join(dir, 'root'), '/fonts/missing.ttf')).toBeNull();
  });
});
