/**
 * The licence gate of check:compat and the list behind THIRD_PARTY_NOTICES.md (ADR 0017).
 */
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { licenseAllowed, shippedPackages } from '../../scripts/lib/shipped-packages.mjs';

const ROOT = resolve(import.meta.dirname, '../..');

describe('licenseAllowed', () => {
  it.each([
    ['MIT', true],
    ['Apache-2.0', true],
    ['(MIT OR GPL-3.0-or-later)', true],
    ['(MIT AND Zlib)', true],
    ['GPL-3.0', false],
    ['LGPL-3.0-only', false],
    ['(GPL-2.0 AND MIT)', false],
    ['(MIT OR Apache-2.0) AND GPL-3.0', false],
    ['UNKNOWN', false],
  ])('%s → %s', (expression, allowed) => {
    expect(licenseAllowed(expression)).toBe(allowed);
  });
});

describe('shippedPackages', () => {
  const code = shippedPackages(ROOT, { optional: false, types: false });
  const names = code.map((p) => p.name);

  it('lists what the app imports and their dependencies, never Electron itself', () => {
    expect(names).toEqual(expect.arrayContaining(['react', 'react-dom', 'docx', 'zod', 'scheduler']));
    expect(names).not.toContain('electron');
  });

  it('leaves out type-only packages and optional native modules on request', () => {
    expect(names.some((n) => n.startsWith('@types/'))).toBe(false);
    expect(names.some((n) => n.startsWith('@napi-rs/'))).toBe(false);
    const audit = shippedPackages(ROOT).map((p) => p.name);
    expect(audit.some((n) => n.startsWith('@napi-rs/'))).toBe(true);
  });

  it('is sorted by code point, so the notices file is the same on every computer', () => {
    expect(names).toEqual([...names].sort());
  });
});
