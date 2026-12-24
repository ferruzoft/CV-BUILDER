/** SA-20261223-03 and -10: what `npm run dist:*` refuses to ship (ADR 0035). */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  FUSE_SENTINEL,
  RELEASE_MARKER,
  TEST_MARKER,
  bundleProblems,
  configuredFuses,
  fuseProblems,
  readFuseWire,
  unknownFuses,
} from '../../scripts/lib/release-check.mjs';
import { createTestHooks } from '../../src/main/test-hooks';

/** A fake binary: some bytes, the sentinel, wire v1 with the given '0'/'1'/'r' states, more bytes. */
const binaryWith = (states: string) =>
  Buffer.concat([
    Buffer.from('MZ…padding…'),
    Buffer.from(FUSE_SENTINEL, 'latin1'),
    Buffer.from([1, states.length]),
    Buffer.from(states, 'latin1'),
    Buffer.from('…more'),
  ]);

const yml = readFileSync(resolve(__dirname, '../../electron-builder.yml'), 'utf8');

describe('release check', () => {
  it('reads electron-builder.yml: the inspector, Node options and run-as-node are off', () => {
    const fuses = configuredFuses(yml);
    expect(fuses).toMatchObject({
      runAsNode: false,
      enableNodeOptionsEnvironmentVariable: false,
      enableNodeCliInspectArguments: false,
      onlyLoadAppFromAsar: true,
    });
  });

  it('reads a fuse wire and accepts one that matches the configuration', () => {
    const wire = readFuseWire(binaryWith('01001100r'));
    expect(wire.map((f) => f.state)).toEqual([
      'off',
      'on',
      'off',
      'off',
      'on',
      'on',
      'off',
      'off',
      'removed',
    ]);
    expect(wire[3]?.name).toBe('enableNodeCliInspectArguments');
    expect(fuseProblems(wire, configuredFuses(yml))).toEqual([]);
  });

  it('refuses a binary with the inspector on', () => {
    const problems = fuseProblems(readFuseWire(binaryWith('01011100')), configuredFuses(yml));
    expect(problems.join('\n')).toMatch(/enableNodeCliInspectArguments is on/);
  });

  it('reads every fuse wire: a universal macOS binary has one per processor (SA-20261223-31)', () => {
    const universal = Buffer.concat([binaryWith('01001100r'), binaryWith('01011100r')]);
    expect(fuseProblems(readFuseWire(universal), configuredFuses(yml)).join('\n')).toMatch(
      /enableNodeCliInspectArguments is on/,
    );
  });

  it('names the fuses it does not know, so that a new one is looked at', () => {
    expect(unknownFuses(readFuseWire(binaryWith('0100110001')), configuredFuses(yml))).toEqual([
      'fuse8 is off',
      'fuse9 is on',
    ]);
  });

  it('refuses a configuration that turns the inspector back on', () => {
    const configured = { ...configuredFuses(yml), enableNodeCliInspectArguments: true };
    const problems = fuseProblems(readFuseWire(binaryWith('01011100')), configured);
    expect(problems.join('\n')).toMatch(/must set enableNodeCliInspectArguments: false/);
  });

  it('refuses something that is not an Electron binary', () => {
    expect(() => readFuseWire(Buffer.from('plain bytes'))).toThrow(/No fuse wire/);
  });

  it('tells a release bundle from a test bundle', () => {
    expect(bundleProblems(Buffer.from(`…${RELEASE_MARKER}…`))).toEqual([]);
    expect(bundleProblems(Buffer.from(`…${TEST_MARKER}…`)).join()).toMatch(/test hooks on/);
    expect(bundleProblems(Buffer.from('…')).join()).toMatch(/no release marker/);
  });
});

describe('test hooks (SA-20261223-10)', () => {
  const env = { CV_BUILDER_E2E_OPEN_FILE: 'C:/somewhere/file.json' };

  it('are read in development and test builds', () => {
    expect(createTestHooks(true, env)('CV_BUILDER_E2E_OPEN_FILE')).toBe('C:/somewhere/file.json');
  });

  it('are ignored in a release build', () => {
    expect(createTestHooks(false, env)('CV_BUILDER_E2E_OPEN_FILE')).toBeUndefined();
  });

  it('are on under Vitest and in the normal build; the release build passes false', () => {
    const source = readFileSync(resolve(__dirname, '../../electron.vite.config.ts'), 'utf8');
    expect(source).toContain("__CV_TEST_HOOKS__: JSON.stringify(mode !== 'release')");
    const pkg = JSON.parse(readFileSync(resolve(__dirname, '../../package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };
    for (const os of ['win', 'mac', 'linux']) {
      expect(pkg.scripts[`dist:${os}`]).toMatch(
        /^electron-vite build --mode release && .* && node scripts\/check-release\.mjs$/,
      );
    }
  });
});
