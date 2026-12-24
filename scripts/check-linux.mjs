/**
 * Tests and packages the app for Linux from any computer with Docker (ADR 0041): `npm run check:linux`, about ten
 * minutes the first time. In Ubuntu it runs the unit tests and the whole E2E suite against the packaged app; then it
 * installs the `.deb` on a clean Ubuntu and the `.rpm` on a clean Fedora, neither with Node.js, and opens the app.
 * `-- --packages` also leaves both packages in `release/<version>/`, only when everything passed.
 *
 * Docker receives a copy of the versioned files and nothing else: this folder also holds private data that git
 * ignores, so it is never mounted or sent whole. The tests run without a network.
 */
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { stripVTControlCharacters } from 'node:util';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const image = (stage) => `cv-builder-linux:${stage}`;
const started = Date.now();
const say = (text) => {
  console.log(`[${String(Math.round((Date.now() - started) / 1000)).padStart(3)} s] ${text}`);
};

/** Runs docker and gives its output; on failure, an error with the end of it. */
function docker(what, args) {
  return new Promise((done, fail) => {
    const child = spawn('docker', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    for (const stream of [child.stdout, child.stderr])
      stream.on('data', (chunk) => {
        output += String(chunk);
      });
    child.on('error', fail);
    child.on('close', (code) => {
      if (code === 0) done(output);
      else fail(new Error(`${what} failed:\n${output.split('\n').slice(-80).join('\n')}`));
    });
  });
}

/**
 * Docker's default filter forbids the calls Chromium's sandbox is made of, and the app rightly refuses to open without
 * it. `unconfined` allows them; it is our own code, as a plain user, with no network and nothing of this computer.
 */
const run = (stage, name, ...command) =>
  docker(`${stage}: ${name}`, [
    'run',
    '--rm',
    '--init',
    '--name',
    `cvb-${stage}-${name}-${String(process.pid)}`,
    '--network',
    'none',
    '--shm-size',
    '1g',
    '--security-opt',
    'seccomp=unconfined',
    image(stage),
    ...command,
  ]);

try {
  execFileSync('docker', ['version', '--format', '{{.Server.Version}}'], { stdio: 'pipe' });
} catch {
  console.error(
    'check-linux: Docker does not answer. Install it or start it (on Windows and macOS, Docker Desktop).',
  );
  process.exit(1);
}
// Docker gets versioned files only, the ones this check watches: none may hold real data.
execFileSync(process.execPath, ['scripts/check-privacy.mjs'], { stdio: 'inherit' });

const context = mkdtempSync(join(tmpdir(), 'cv-builder-linux-'));
try {
  const files = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0');
  for (const file of files.filter((f) => f !== '' && existsSync(f))) {
    mkdirSync(dirname(join(context, file)), { recursive: true });
    cpSync(file, join(context, file));
  }
  const build = (stage, ...more) =>
    docker(`Building ${stage}`, [
      'build',
      '--progress=plain',
      '--file',
      join(context, 'docker', 'linux', 'Dockerfile'),
      '--target',
      stage,
      ...(more.length > 0 ? more : ['--tag', image(stage)]),
      context,
    ]);

  /** Each part says how it went as soon as it ends; the others go on. */
  const part = async (name, work) => {
    try {
      say(`${name}: ${await work()}`);
    } catch (error) {
      process.exitCode = 1;
      say(`${name}: FAILED`);
      console.error(error instanceof Error ? error.message : String(error));
    }
  };
  const summary = (output) =>
    stripVTControlCharacters(output)
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => /^(Tests\s|\d+ (passed|skipped|flaky))/.test(line))
      .join(', ');
  const suite = async (shard) =>
    summary(
      await run(
        'e2e',
        `part${String(shard)}`,
        ...['xvfb-run', '-a', '-s', '-screen 0 1920x1080x24', 'bash', '-c'],
        `openbox & npx playwright test --reporter=list --shard=${String(shard)}/3`,
      ),
    );
  const installed = async (stage) => {
    await build(stage);
    return (await run(stage, 'opens')).trim();
  };

  await build('app');
  say('Ubuntu with the project: ready');
  // One thing after another: the app waits until each save is on the disk, and Docker writing gigabytes meanwhile
  // makes the tests that measure time, or wait for a save, fail.
  await part('unit tests', async () => summary(await run('app', 'unit', 'npm', 'test')));
  await build('e2e');
  await Promise.all(
    [1, 2, 3].map((shard) => part(`packaged E2E, part ${String(shard)} of 3`, () => suite(shard))),
  );
  await Promise.all([
    part('.deb on a clean Ubuntu', () => installed('ubuntu')),
    part('.rpm on a clean Fedora', () => installed('fedora')),
  ]);
  if (process.exitCode === 1) console.error('check-linux: something failed, see above.');
  else if (process.argv.includes('--packages')) {
    const folder = join('release', version);
    await build('packages', '--output', `type=local,dest=${folder}`);
    say(`packages in ${folder}`);
  }
} finally {
  rmSync(context, { recursive: true, force: true });
  // Docker's build cache is enough to make the next run quick; the images would pile up.
  for (const stage of ['fedora', 'ubuntu', 'e2e', 'app'])
    await docker('Removing the images', ['image', 'rm', image(stage)]).catch(() => undefined);
}
