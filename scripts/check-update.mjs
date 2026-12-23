/**
 * Proves that updating and uninstalling leave the person's data alone (ADR 0038): `npm run check:update`, Windows
 * only, about 20 seconds. It installs an "older" CV Builder, puts data in its folder, installs this version over it
 * silently, uninstalls, and compares the data after each step.
 *
 * Everything uses the name "CV Builder Test", with its own data folder and registry entries, so the CV Builder
 * installed on this computer and its data are never touched; and a stand-in for the app, so it needs no build.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const NAME = 'CV Builder Test';
const OLD = '0.0.1';
const { version: NEW } = JSON.parse(readFileSync('package.json', 'utf8'));
const UNINSTALL = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall';

if (process.platform !== 'win32') {
  console.log('check-update: Windows only.');
  process.exit(0);
}
const data = join(process.env.APPDATA ?? '', NAME);
if (existsSync(data)) {
  console.error(`check-update: ${data} exists already; look at what it holds and remove it first.`);
  process.exit(1);
}

const work = mkdtempSync(join(tmpdir(), 'cv-builder-update-'));
const target = join(work, 'installed');
const app = join(work, 'app');
mkdirSync(join(app, 'resources'), { recursive: true });
copyFileSync(join(process.env.SystemRoot ?? 'C:/Windows', 'System32/whoami.exe'), join(app, `${NAME}.exe`));

/** The real configuration and installer script, under the test name. */
const config = join(work, 'electron-builder.test.json');
writeFileSync(
  config,
  JSON.stringify({
    extends: resolve('electron-builder.yml'),
    appId: 'local.cvbuilder.test',
    productName: NAME,
    extraMetadata: { name: 'cv-builder-test', productName: NAME },
    nsis: { createDesktopShortcut: false, createStartMenuShortcut: false, differentialPackage: false },
  }),
);

function installer(version) {
  const cli = createRequire(import.meta.url).resolve('electron-builder/cli.js');
  const out = join(work, version);
  const args = ['--win', 'nsis', '--x64', '--config', config, '--prepackaged', app, '--publish', 'never'];
  args.push(`-c.extraMetadata.version=${version}`, `-c.directories.output=${out}`);
  const { status, stdout, stderr } = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
  if (status !== 0) throw new Error(`building the ${version} installer failed:\n${stdout}${stderr}`);
  return join(out, `CV-Builder-${version}-setup-x64.exe`);
}

/** The test app's uninstall entry — only the one whose own name is the test name — with its version and command. */
function installed() {
  const read = (...args) => {
    try {
      return execFileSync('reg', ['query', ...args], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      });
    } catch {
      return ''; // nothing found
    }
  };
  let key = null;
  for (const line of read(UNINSTALL, '/s', '/v', 'DisplayName').split(/\r?\n/)) {
    if (line.startsWith('HKEY_')) key = line.trim();
    else if (/^\s+DisplayName\s+REG_SZ\s+(.*)$/.exec(line)?.[1].startsWith(`${NAME} `)) break;
    else if (line.trim() !== '') key = null;
  }
  if (key === null) return null;
  const entry = read(key);
  const value = (name) => new RegExp(`${name}\\s+REG_SZ\\s+(.*)`).exec(entry)?.[1].trim() ?? '';
  return { version: value('DisplayVersion'), uninstall: value('QuietUninstallString') };
}

function install(exe) {
  // `/D=` last and without quotes: NSIS reads everything after it as the folder.
  const { status } = spawnSync(exe, ['/S', `/D=${target}`], { windowsVerbatimArguments: true });
  if (status !== 0) throw new Error(`${exe} ended with ${String(status)}`);
}

function snapshot(dir) {
  const files = readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile());
  return files
    .map((e) => join(e.parentPath, e.name))
    .sort()
    .map((path) => `${path} ${createHash('sha256').update(readFileSync(path)).digest('hex')}`)
    .join('\n');
}

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function uninstall() {
  const entry = installed();
  if (!entry) return;
  spawnSync(entry.uninstall, { shell: true });
  // The uninstaller copies itself elsewhere and returns at once.
  for (let i = 0; i < 100 && installed(); i++) await sleep(200);
  if (installed()) throw new Error('the test app could not be uninstalled');
}

let failed = false;
function check(what, ok) {
  console.log(`${ok ? '  ok  ' : ' FAIL '} ${what}`);
  failed ||= !ok;
}

try {
  const [older, current] = [installer(OLD), installer(NEW)];
  for (const file of [
    'data/cv.json',
    'data/backups/copy.json',
    'themes/mine/manifest.json',
    'preferences.json',
  ]) {
    mkdirSync(dirname(join(data, file)), { recursive: true });
    copyFileSync('fixtures/cv-fixture.json', join(data, file));
  }
  const before = snapshot(data);

  install(older);
  check(`version ${OLD} is installed`, installed()?.version === OLD);
  install(current);
  check(`version ${NEW} replaced it`, installed()?.version === NEW);
  check('the data is the same after updating', snapshot(data) === before);
  await uninstall();
  check('the app is gone after uninstalling', !existsSync(join(target, `${NAME}.exe`)));
  check('the data is the same after uninstalling', snapshot(data) === before);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  failed = true;
} finally {
  await uninstall().catch((error) => console.error(String(error)));
  rmSync(data, { recursive: true, force: true });
  rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
}
process.exit(failed ? 1 : 0);
