/**
 * Proves that updating and uninstalling leave the person's data alone (ADR 0038): `npm run check:update`, Windows
 * only, about 20 seconds. It installs an "older" CV Builder, puts data in its folder, installs this version over it
 * silently, uninstalls, and compares the data after each step. The older one is built with the old NSIS, as 0.1.2 and
 * earlier were: it is their uninstaller that runs in an update (ADR 0043). It also asks for a folder that holds
 * someone's files and for the data folder itself, both of which the installer must refuse (SA-20261223-28).
 *
 * Everything uses the name "CV Builder Test", with its own data folder and registry entries, so the CV Builder
 * installed on this computer and its data are never touched; and a stand-in for the app, so it needs no build.
 */
import { execFile, execFileSync, spawnSync } from 'node:child_process';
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
import { promisify } from 'node:util';
import { installerProblems } from './lib/release-check.mjs';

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

/** Where electron-builder's installer copies itself, for apps that update themselves (backlog item 38). */
const copyOfInstaller = join(
  process.env.LOCALAPPDATA ?? tmpdir(),
  'cv-builder-test-updater',
  'installer.exe',
);

const work = mkdtempSync(join(tmpdir(), 'cv-builder-update-'));
const target = join(work, 'installed');

/** The real configuration and installer script, under the test name. */
function configuration(version) {
  const config = join(work, `electron-builder.${version}.json`);
  const oldNsis = { toolsets: { nsis: '0.0.0' }, artifactBuildStarted: null };
  writeFileSync(
    config,
    JSON.stringify({
      extends: resolve('electron-builder.yml'),
      appId: 'local.cvbuilder.test',
      productName: NAME,
      extraMetadata: { name: 'cv-builder-test', productName: NAME },
      nsis: { createDesktopShortcut: false, createStartMenuShortcut: false, differentialPackage: false },
      ...(version === OLD ? oldNsis : {}),
    }),
  );
  return config;
}

async function installer(version) {
  const app = join(work, `app-${version}`);
  mkdirSync(join(app, 'resources'), { recursive: true });
  copyFileSync(join(process.env.SystemRoot ?? 'C:/Windows', 'System32/whoami.exe'), join(app, `${NAME}.exe`));
  const cli = createRequire(import.meta.url).resolve('electron-builder/cli.js');
  const out = join(work, version);
  const args = [
    '--win',
    'nsis',
    '--x64',
    '--config',
    configuration(version),
    '--prepackaged',
    app,
    '--publish',
    'never',
  ];
  args.push(`-c.extraMetadata.version=${version}`, `-c.directories.output=${out}`);
  await promisify(execFile)(process.execPath, [cli, ...args]).catch((error) => {
    throw new Error(`building the ${version} installer failed:\n${error.stdout}${error.stderr}`);
  });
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

/** Installs silently in `folder` and returns the exit code. */
function installIn(exe, folder) {
  // `/D=` last and without quotes: NSIS reads everything after it as the folder.
  return spawnSync(exe, ['/S', `/D=${folder}`], { windowsVerbatimArguments: true }).status;
}

function install(exe) {
  const status = installIn(exe, target);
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
  const [older, current] = await Promise.all([installer(OLD), installer(NEW)]);
  check('the older one was built with the old NSIS', installerProblems(readFileSync(older)).length > 0);
  check('this one with a current NSIS', installerProblems(readFileSync(current)).length === 0);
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
  check('the installer left no copy of itself', !existsSync(dirname(copyOfInstaller)));
  mkdirSync(dirname(copyOfInstaller), { recursive: true });
  writeFileSync(copyOfInstaller, 'left by 0.1.2 or earlier');
  await uninstall();
  check('the app is gone after uninstalling', !existsSync(join(target, `${NAME}.exe`)));
  check('the data is the same after uninstalling', snapshot(data) === before);
  check('a copy of the installer that was there is gone', !existsSync(dirname(copyOfInstaller)));

  // Uninstalling deletes the app's folder whole, so the app never goes into one that holds anything else.
  const ERROR_DIR_NOT_EMPTY = 145;
  const shared = join(work, `${NAME} documents`);
  mkdirSync(shared);
  writeFileSync(join(shared, 'letter.txt'), 'mine');
  const mine = snapshot(shared);
  check("a folder with someone's files is refused", installIn(current, shared) === ERROR_DIR_NOT_EMPTY);
  check('the data folder is refused', installIn(current, data) === ERROR_DIR_NOT_EMPTY);
  check('a folder inside it too', installIn(current, join(data, 'new')) === ERROR_DIR_NOT_EMPTY);
  check('nothing was installed', installed() === null);
  await uninstall();
  check('those files are the same', snapshot(shared) === mine && snapshot(data) === before);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  failed = true;
} finally {
  await uninstall().catch((error) => console.error(String(error)));
  rmSync(data, { recursive: true, force: true });
  rmSync(dirname(copyOfInstaller), { recursive: true, force: true });
  rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
}
process.exit(failed ? 1 : 0);
