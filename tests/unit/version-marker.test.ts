/** The first start of another version says that the CVs are still there (ADR 0038). */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { compareVersions, noteVersion } from '../../src/main/system/version-marker';

let dir: string;
const marker = () => JSON.parse(readFileSync(join(dir, 'versions.json'), 'utf8')) as unknown;
const withCv = () => {
  mkdirSync(join(dir, 'data'), { recursive: true });
  writeFileSync(join(dir, 'data', 'cv.json'), '{}');
};

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'cv-version-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('noteVersion', () => {
  it('says nothing on a computer without a CV, but remembers the version', async () => {
    expect(await noteVersion(dir, '0.1.2')).toBeNull();
    expect(marker()).toEqual({ last: '0.1.2', seen: ['0.1.2'] });
    withCv();
    expect(await noteVersion(dir, '0.1.2')).toBeNull();
  });

  it('data from a version that left no record (0.1.1 and earlier): an update, once', async () => {
    withCv();
    expect(await noteVersion(dir, '0.1.2')).toEqual({ from: null, to: '0.1.2', kind: 'updated' });
    expect(await noteVersion(dir, '0.1.2')).toBeNull();
  });

  it('names the version before, and tells an older one from a newer one', async () => {
    withCv();
    await noteVersion(dir, '0.1.2');
    expect(await noteVersion(dir, '0.1.10')).toEqual({ from: '0.1.2', to: '0.1.10', kind: 'updated' });
    expect(await noteVersion(dir, '0.1.9')).toEqual({ from: '0.1.10', to: '0.1.9', kind: 'older' });
  });

  it('two versions taking turns (portable and installed) are not announced every time', async () => {
    withCv();
    await noteVersion(dir, '0.1.2');
    await noteVersion(dir, '0.1.3');
    expect(await noteVersion(dir, '0.1.2')).toBeNull();
    expect(await noteVersion(dir, '0.1.3')).toBeNull();
    expect(marker()).toEqual({ last: '0.1.3', seen: ['0.1.2', '0.1.3'] });
  });

  it.each(['not json', 'null', '[]', '{"last": 5, "seen": "x"}', '{"last": "<b>", "seen": ["../x", 1]}'])(
    'a damaged record (%s) is no record',
    async (text) => {
      withCv();
      writeFileSync(join(dir, 'versions.json'), text);
      expect(await noteVersion(dir, '0.1.2')).toEqual({ from: null, to: '0.1.2', kind: 'updated' });
    },
  );
});

describe('compareVersions', () => {
  it.each([
    ['0.1.2', '0.1.10', -1],
    ['1.0.0', '0.9.9', 1],
    ['0.1.2', '0.1.2', 0],
    ['0.2.0-beta', '0.2.0', -1],
    ['0.2.0', '0.2.0-beta', 1],
    ['0.2.0-alpha', '0.2.0-beta', -1],
  ])('%s and %s', (a, b, sign) => {
    expect(Math.sign(compareVersions(a, b))).toBe(sign);
  });
});
