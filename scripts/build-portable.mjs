/**
 * Builds the portable .exe (ADR 0037) from the app `electron-builder --win` has just unpacked in
 * release/<version>/win-unpacked: electron-builder's nsis target with our own script (build/portable.nsi).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const app = `release/${version}/win-unpacked`; // the same folder build/portable.nsi packs
if (!existsSync(app)) {
  console.error(`build-portable: ${app} is missing; run "npm run dist:win".`);
  process.exit(1);
}
const cli = createRequire(import.meta.url).resolve('electron-builder/cli.js');
const args = ['--win', 'nsis', '--x64', '--config', 'electron-builder.portable.yml', '--prepackaged', app];
const { status } = spawnSync(process.execPath, [cli, ...args, '--publish', 'never'], { stdio: 'inherit' });
process.exit(status ?? 1);
