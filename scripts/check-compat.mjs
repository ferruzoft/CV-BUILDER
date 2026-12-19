#!/usr/bin/env node
/**
 * npm run check:compat
 *
 * Local compatibility & security report (there is no remote CI):
 *  1. Toolchain: Node/npm in use, and the Node/Chromium bundled with the installed Electron.
 *  2. Electron support window (latest 3 stable majors, per Electron's release policy).
 *  3. `npm outdated`: dependencies with newer versions.
 *  4. `npm audit`: vulnerabilities, split into what ships in the app vs build tooling.
 *
 * Every runtime library is a devDependency bundled by Vite (ADR 0015), so `npm audit --omit=dev`
 * sees nothing. "Shipped" packages are the ones the app's source imports (src/, tests excluded)
 * plus their dependency closure in package-lock.json.
 *
 * Exit code 1 when: any CRITICAL vulnerability, any HIGH vulnerability in a shipped package,
 * or the installed Electron major is out of support. Everything else is
 * reported as a warning; accepted findings are justified in docs/COMPATIBILITY.md.
 */
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const isWindows = process.platform === 'win32';
let failed = false;

function npm(args) {
  // npm is a .cmd shim on Windows, which needs a shell. Arguments are fixed literals.
  const res = spawnSync(`npm ${args}`, { shell: true, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return res.stdout ?? '';
}

function heading(title) {
  console.log(`\n=== ${title} ===`);
}

// 1. Toolchain -------------------------------------------------------------
heading('Toolchain');
console.log(
  `Node (tooling) ${process.versions.node} · npm ${npm('--version').trim()} · ${process.platform}/${process.arch}`,
);
const electronPkg = require('electron/package.json');
const electronBinary = require('electron');
const versions = spawnSync(electronBinary, ['-p', 'JSON.stringify(process.versions)'], {
  env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
  encoding: 'utf8',
  shell: false,
  windowsHide: isWindows,
});
try {
  const v = JSON.parse(versions.stdout);
  console.log(`Electron ${v.electron} · bundled Node ${v.node} · Chromium ${v.chrome} · V8 ${v.v8}`);
} catch {
  console.log(`Electron ${electronPkg.version} (could not query bundled runtime versions)`);
}

// 2. Electron support window -----------------------------------------------
heading('Electron support window');
const installedMajor = Number(electronPkg.version.split('.')[0]);
try {
  const res = await fetch('https://releases.electronjs.org/releases.json', {
    signal: AbortSignal.timeout(15_000),
  });
  const releases = await res.json();
  const stableMajors = [
    ...new Set(releases.filter((r) => !r.version.includes('-')).map((r) => Number(r.version.split('.')[0]))),
  ].sort((a, b) => b - a);
  const supported = stableMajors.slice(0, 3);
  const latestOfMajor = releases.find(
    (r) => r.version.startsWith(`${installedMajor}.`) && !r.version.includes('-'),
  );
  console.log(`Supported stable majors: ${supported.join(', ')}`);
  console.log(
    `Installed: ${electronPkg.version} · latest ${installedMajor}.x: ${latestOfMajor?.version ?? 'n/a'}`,
  );
  if (!supported.includes(installedMajor)) {
    console.log(`✖ Electron ${installedMajor} is OUT of the security support window.`);
    failed = true;
  } else {
    console.log('✔ Electron major is within the support window.');
  }
} catch (error) {
  console.log(`⚠ Could not reach releases.electronjs.org (offline?): ${error.message}`);
}

// 3. Outdated --------------------------------------------------------------
heading('npm outdated');
const outdatedRaw = npm('outdated --json').trim();
const outdated = outdatedRaw ? JSON.parse(outdatedRaw) : {};
const rows = Object.entries(outdated);
if (rows.length === 0) {
  console.log('✔ All dependencies are at their latest versions.');
} else {
  for (const [name, info] of rows) {
    console.log(`  ${name.padEnd(30)} ${String(info.current).padEnd(12)} → latest ${info.latest}`);
  }
  console.log(
    `⚠ ${rows.length} package(s) have newer versions. Review docs/COMPATIBILITY.md before upgrading.`,
  );
}

// 4. Audit -----------------------------------------------------------------
function auditSummary(extraArgs) {
  const raw = npm(`audit --json ${extraArgs}`);
  const report = JSON.parse(raw || '{}');
  return { counts: report.metadata?.vulnerabilities ?? {}, vulns: report.vulnerabilities ?? {} };
}

/** Bare package names imported by the app's source (main, preload, renderer, core, shared). */
function importedPackages(dir, found = new Set()) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) importedPackages(path, found);
    else if (/\.(ts|tsx|mts|cts|js|mjs)$/.test(entry.name)) {
      const text = readFileSync(path, 'utf8');
      for (const m of text.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"./][^'"]*)['"]/g)) {
        const spec = m[1];
        if (spec.startsWith('node:')) continue;
        const parts = spec.split('/');
        found.add(spec.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0]);
      }
    }
  }
  return found;
}

/** Those packages plus everything they depend on, resolved through package-lock.json. */
function shippedClosure() {
  const lock = JSON.parse(readFileSync('package-lock.json', 'utf8')).packages ?? {};
  const names = new Set();
  const queue = [...importedPackages('src')].filter((n) => n !== 'electron').map((n) => `node_modules/${n}`);
  const seen = new Set();
  while (queue.length > 0) {
    const key = queue.pop();
    if (seen.has(key) || !lock[key]) continue;
    seen.add(key);
    names.add(key.slice(key.lastIndexOf('node_modules/') + 'node_modules/'.length));
    const deps = { ...lock[key].dependencies, ...lock[key].optionalDependencies };
    for (const dep of Object.keys(deps)) {
      // npm's resolution: nearest node_modules walking up from the dependent package.
      let base = key;
      let resolved = null;
      for (;;) {
        const candidate = `${base}/node_modules/${dep}`;
        if (lock[candidate]) {
          resolved = candidate;
          break;
        }
        const cut = base.lastIndexOf('/node_modules/');
        if (cut < 0) break;
        base = base.slice(0, cut);
      }
      queue.push(resolved ?? `node_modules/${dep}`);
    }
  }
  return names;
}

const all = auditSummary('');
const shipped = shippedClosure();
heading(`npm audit (shipped in the app: ${shipped.size} packages)`);
const shippedFindings = Object.entries(all.vulns).filter(([name]) => shipped.has(name));
for (const [name, v] of shippedFindings) console.log(`  ${v.severity.padEnd(9)} ${name}`);
if (shippedFindings.some(([, v]) => v.severity === 'high' || v.severity === 'critical')) {
  console.log('✖ HIGH/CRITICAL vulnerabilities in packages that ship in the app.');
  failed = true;
} else {
  console.log('✔ No high/critical vulnerabilities in packages that ship in the app.');
}

heading('npm audit (all dependencies, incl. build tooling)');
console.log(JSON.stringify(all.counts));
for (const [name, v] of Object.entries(all.vulns)) {
  console.log(`  ${v.severity.padEnd(9)} ${name}${v.isDirect ? ' (direct)' : ''}`);
}
if ((all.counts.critical ?? 0) > 0) {
  console.log('✖ CRITICAL vulnerabilities found.');
  failed = true;
} else if ((all.counts.total ?? 0) > 0) {
  console.log(
    '⚠ Non-critical findings in development tooling: see "Accepted audit findings" in docs/COMPATIBILITY.md.',
  );
}

console.log(failed ? '\nResult: FAIL' : '\nResult: OK');
process.exit(failed ? 1 : 0);
