/** SA-20261223-03, -10 and -29: what `npm run dist:*` refuses to ship (ADRs 0035 and 0043). */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  FUSE_SENTINEL,
  RELEASE_MARKER,
  TEST_MARKER,
  bundleProblems,
  configuredFuses,
  configuredNsis,
  fuseProblems,
  installerProblems,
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
      'wasmTrapHandlers is off',
      'fuse9 is on',
    ]);
    // Already looked at, in the state Electron gives it.
    expect(unknownFuses(readFuseWire(binaryWith('010011001')), configuredFuses(yml))).toEqual([]);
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

describe('the NSIS that builds the installers (SA-20261223-29)', () => {
  const installer = (version: string) =>
    Buffer.from(`MZ…<description>Nullsoft Install System v${version}</description>…`);

  it('accepts 3.12 and later', () => {
    for (const version of ['3.12', '3.13', '3.20.1', '4.0', '10.1']) {
      expect(installerProblems(installer(version))).toEqual([]);
    }
  });

  it("refuses an older one: electron-builder's default is 3.0.4.1, which says 3.04", () => {
    for (const version of ['3.04', '3.09', '3.11', '3.1', '2.51']) {
      expect(installerProblems(installer(version)).join()).toMatch(/older than 3\.12/);
    }
  });

  it('refuses a file that does not say it', () => {
    expect(installerProblems(Buffer.from('plain bytes')).join()).toMatch(/No NSIS version found/);
    expect(installerProblems(installer('?')).join()).toMatch(/No NSIS version found/);
  });

  it('is chosen in electron-builder.yml, with the hook that lets it run on Windows', () => {
    expect(configuredNsis(yml)).toBe('1.2.1');
    expect(yml).toContain('artifactBuildStarted: ./scripts/nsis-compiler.mjs');
    expect(() => configuredNsis('nsis:\n  oneClick: false\n')).toThrow(/no toolsets\.nsis/);
  });

  it('the portable gives Windows the process as a number', () => {
    // StdUtils gives a process as "hProc:000005A4": only its own functions understand it (ADR 0043).
    const portable = readFileSync(resolve(__dirname, '../../build/portable.nsi'), 'utf8');
    expect(portable).toMatch(/ExecShellWaitEx\} \$R1 \$R2 /);
    expect(portable).not.toMatch(/System::Call '[^']*\bp R2\b/);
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
