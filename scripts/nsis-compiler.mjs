/**
 * electron-builder hook that runs before it builds an installer or the portable (ADR 0043): on Windows, the compiler of
 * the NSIS set chosen in electron-builder.yml is called directly instead of through the set's `makensis.cmd`. Since
 * 7.1.0, cross-spawn doubles the quotes of what it hands to a .cmd file, for safety, and NSIS cannot read them:
 * "unterminated string parsing line at <command line>" (https://github.com/electron-userland/electron-builder/issues/10689).
 * electron-builder does the same by itself in the version after 26.18.1: remove this file and its line then.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { configuredNsis } from './lib/release-check.mjs';

export async function artifactBuildStarted({ targetPresentableName }) {
  if (process.platform !== 'win32' || targetPresentableName !== 'nsis') return;
  if (process.env.ELECTRON_BUILDER_NSIS_DIR) return;
  const { getNsisPluginsPath } = createRequire(import.meta.url)('app-builder-lib/out/toolsets/windows.js');
  const yml = readFileSync(new URL('../electron-builder.yml', import.meta.url), 'utf8');
  // Downloads the set the first time and checks its hash, as electron-builder would: …/windows/Plugins, beside Bin.
  process.env.ELECTRON_BUILDER_NSIS_DIR = dirname(await getNsisPluginsPath(configuredNsis(yml)));
}
