#!/usr/bin/env node
/**
 * Last step of `npm run dist:*`: fails when a release build could ship the Node inspector or the test hooks
 * (SA-20261223-03, -10; ADR 0035), or installers of an old NSIS (ADR 0043). Reads every unpacked app and every .exe
 * under release/<version>/.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  bundleProblems,
  configuredFuses,
  fuseProblems,
  installerProblems,
  readFuseWire,
  unknownFuses,
} from './lib/release-check.mjs';

const root = process.cwd();
const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const releaseDir = join(root, 'release', version);
const configured = configuredFuses(readFileSync(join(root, 'electron-builder.yml'), 'utf8'));

/** The binary holding the fuse wire and the app.asar of an unpacked app folder, by platform. */
function appFiles(dir) {
  const app = readdirSync(dir).find((name) => name.endsWith('.app'));
  if (app) {
    const contents = join(dir, app, 'Contents');
    return {
      binary: join(contents, 'Frameworks', 'Electron Framework.framework', 'Electron Framework'),
      asar: join(contents, 'Resources', 'app.asar'),
    };
  }
  const exe = readdirSync(dir).find((name) => name.endsWith('.exe') && !/^uninstall/i.test(name));
  return {
    binary: join(dir, exe ?? 'cv-builder'),
    asar: join(dir, 'resources', 'app.asar'),
  };
}

const unpacked = existsSync(releaseDir)
  ? readdirSync(releaseDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && /^(win|linux|mac)/.test(entry.name))
      .map((entry) => join(releaseDir, entry.name))
  : [];
if (unpacked.length === 0) {
  console.error(`check-release: no unpacked app under ${releaseDir}`);
  process.exit(1);
}

let failed = false;
for (const name of readdirSync(releaseDir).filter((file) => file.endsWith('.exe'))) {
  const problems = installerProblems(readFileSync(join(releaseDir, name)));
  if (problems.length === 0) console.log(`check-release: ${name} — built with a current NSIS.`);
  failed ||= problems.length > 0;
  for (const problem of problems) console.error(`check-release: ${name} — ${problem}`);
}
for (const dir of unpacked) {
  const { binary, asar } = appFiles(dir);
  const wire = readFuseWire(readFileSync(binary));
  const problems = [...fuseProblems(wire, configured), ...bundleProblems(readFileSync(asar))];
  const name = dir.slice(releaseDir.length + 1);
  for (const fuse of unknownFuses(wire, configured)) {
    console.log(`check-release: ${name} — ${fuse}, not in electron-builder.yml: see what it does.`);
  }
  if (problems.length === 0) {
    console.log(`check-release: ${name} — fuses as configured (inspector off), test hooks off.`);
  } else {
    failed = true;
    for (const problem of problems) console.error(`check-release: ${name} — ${problem}`);
  }
}
process.exit(failed ? 1 : 0);
