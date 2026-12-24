/**
 * Checks a release build before it is published (SA-20261223-03, -10; ADR 0035): the Electron fuses baked into the
 * binary match `electron-builder.yml` — with the Node inspector off, whatever the file says — the app's main bundle
 * was built with the test hooks off, and the Windows installers were built with a current NSIS (ADR 0043). Pure
 * functions; `scripts/check-release.mjs` reads the files.
 */

/** Marks the fuse wire inside an Electron binary (the same constant `@electron/fuses` uses). */
export const FUSE_SENTINEL = 'dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX';

/** Fuse wire v1, in wire order, as `electron-builder.yml` names them. */
export const FUSE_NAMES = [
  'runAsNode',
  'enableCookieEncryption',
  'enableNodeOptionsEnvironmentVariable',
  'enableNodeCliInspectArguments',
  'enableEmbeddedAsarIntegrityValidation',
  'onlyLoadAppFromAsar',
  'loadBrowserProcessSpecificV8Snapshot',
  'grantFileProtocolExtraPrivileges',
  'wasmTrapHandlers',
];

/**
 * Fuses that electron-builder cannot set yet, already looked at in the state Electron gives them. `wasmTrapHandlers`:
 * how WebAssembly notices that it left its memory; the other way is as safe, and slower (SA-20261224-36).
 * @type {Record<string, string>}
 */
const LOOKED_AT = { wasmTrapHandlers: 'on' };

/** Fuses that must be off in anything we publish, whatever the configuration says. */
export const ALWAYS_OFF = [
  'runAsNode',
  'enableNodeOptionsEnvironmentVariable',
  'enableNodeCliInspectArguments',
];

/** What a release build of the main bundle contains, and what a test build contains instead. */
export const RELEASE_MARKER = 'createTestHooks(false, process.env)';
export const TEST_MARKER = 'createTestHooks(true, process.env)';

/**
 * Reads every fuse wire of an Electron binary (or framework, on macOS): a universal one holds a wire per processor
 * (SA-20261223-31).
 * @param {Uint8Array} binary
 * @returns {{ name: string, state: 'on' | 'off' | 'removed' | 'unknown' }[]} one entry per fuse in each wire
 */
export function readFuseWire(binary) {
  const buffer = Buffer.from(binary.buffer, binary.byteOffset, binary.byteLength);
  const wires = [];
  let at = buffer.indexOf(FUSE_SENTINEL, 0, 'latin1');
  if (at === -1) throw new Error('No fuse wire found: is this an Electron binary?');
  for (; at !== -1; at = buffer.indexOf(FUSE_SENTINEL, at + 1, 'latin1')) wires.push(...wireAt(buffer, at));
  return wires;
}

/**
 * The fuse wire whose sentinel starts at `at`.
 * @param {Buffer} buffer
 * @param {number} at
 * @returns {{ name: string, state: 'on' | 'off' | 'removed' | 'unknown' }[]}
 */
function wireAt(buffer, at) {
  const start = at + FUSE_SENTINEL.length;
  const version = buffer[start];
  if (version !== 1) throw new Error(`Unknown fuse wire version ${String(version)}.`);
  const length = buffer[start + 1] ?? 0;
  /** @type {Record<number, 'on' | 'off' | 'removed'>} '0', '1', 'r' */
  const states = { 0x30: 'off', 0x31: 'on', 0x72: 'removed' };
  return Array.from({ length }, (_, i) => ({
    name: FUSE_NAMES[i] ?? `fuse${String(i)}`,
    state: states[buffer[start + 2 + i] ?? -1] ?? 'unknown',
  }));
}

/**
 * The `electronFuses:` block of `electron-builder.yml` (simple `key: true|false` lines).
 * @param {string} yml
 * @returns {Record<string, boolean>}
 */
export function configuredFuses(yml) {
  const block = /^electronFuses:\s*\n((?:[ \t]+.*\n?|\s*\n)*)/m.exec(yml);
  if (!block) throw new Error('electron-builder.yml has no electronFuses block.');
  /** @type {Record<string, boolean>} */
  const fuses = {};
  for (const match of (block[1] ?? '').matchAll(/^[ \t]+([A-Za-z0-9]+):\s*(true|false)\s*$/gm)) {
    fuses[match[1] ?? ''] = match[2] === 'true';
  }
  return fuses;
}

/**
 * Problems of one binary's fuses against the configuration; empty when it may ship.
 * @param {{ name: string, state: string }[]} wire
 * @param {Record<string, boolean>} configured
 * @returns {string[]}
 */
export function fuseProblems(wire, configured) {
  const problems = [];
  for (const name of ALWAYS_OFF) {
    if (configured[name] !== false) problems.push(`electron-builder.yml must set ${name}: false.`);
  }
  for (const { name, state } of wire) {
    const wanted = configured[name];
    if (wanted === undefined) continue; // newer than the configuration: `unknownFuses` names it
    if (state === 'removed') continue;
    if ((state === 'on') !== wanted) {
      problems.push(`Fuse ${name} is ${state}, electron-builder.yml says ${wanted ? 'on' : 'off'}.`);
    }
  }
  for (const name of Object.keys(configured)) {
    if (!wire.some((fuse) => fuse.name === name))
      problems.push(`Fuse ${name} is not in this Electron's fuse wire.`);
  }
  return problems;
}

/**
 * Fuses the configuration says nothing about (a newer Electron adds them), with their state, to look at. Not the ones
 * that were looked at, unless their state is another.
 * @param {{ name: string, state: string }[]} wire
 * @param {Record<string, boolean>} configured
 * @returns {string[]}
 */
export function unknownFuses(wire, configured) {
  const unknown = wire.filter(
    ({ name, state }) => configured[name] === undefined && LOOKED_AT[name] !== state,
  );
  return [...new Set(unknown.map(({ name, state }) => `${name} is ${state}`))];
}

/** Installers of an older NSIS let another account of the same computer take their rights (ADR 0043). */
export const OLDEST_NSIS = '3.12';

/**
 * The NSIS set of `electron-builder.yml` (`toolsets:` → `nsis:`).
 * @param {string} yml
 * @returns {string}
 */
export function configuredNsis(yml) {
  const found = /^toolsets:\s*\n(?:[ \t]+.*\n)*?[ \t]+nsis:\s*['"]?([\d.]+)/m.exec(yml);
  if (!found?.[1]) throw new Error('electron-builder.yml has no toolsets.nsis.');
  return found[1];
}

/**
 * Problems of a Windows installer or portable: NSIS writes its version in the manifest of each one.
 * @param {Uint8Array} exe
 * @returns {string[]}
 */
export function installerProblems(exe) {
  const buffer = Buffer.from(exe.buffer, exe.byteOffset, exe.byteLength);
  const mark = 'Nullsoft Install System v';
  const at = buffer.indexOf(mark, 0, 'latin1');
  const version = at === -1 ? '' : buffer.toString('latin1', at + mark.length, at + mark.length + 10);
  const [, major, minor] = /^(\d+)\.(\d+)/.exec(version) ?? [];
  if (major === undefined || minor === undefined) return ['No NSIS version found: is this an installer?'];
  const [oldestMajor = 0, oldestMinor = 0] = OLDEST_NSIS.split('.').map(Number);
  const isCurrent =
    Number(major) > oldestMajor || (Number(major) === oldestMajor && Number(minor) >= oldestMinor);
  return isCurrent ? [] : [`Built with NSIS ${major}.${minor}, older than ${OLDEST_NSIS}.`];
}

/**
 * Problems of the packed app (`app.asar`, read as bytes: asar stores files uncompressed).
 * @param {Uint8Array} asar
 * @returns {string[]}
 */
export function bundleProblems(asar) {
  const buffer = Buffer.from(asar.buffer, asar.byteOffset, asar.byteLength);
  const problems = [];
  if (buffer.includes(TEST_MARKER, 0, 'latin1')) {
    problems.push(
      'The main bundle was built with test hooks on: build with `electron-vite build --mode release`.',
    );
  } else if (!buffer.includes(RELEASE_MARKER, 0, 'latin1')) {
    problems.push('The main bundle has no release marker: was src/main/test-hooks.ts changed?');
  }
  return problems;
}
