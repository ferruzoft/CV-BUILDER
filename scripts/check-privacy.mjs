#!/usr/bin/env node
/**
 * npm run check:privacy  (first step of `npm run verify`, the git pre-commit hook and the Claude Code hook)
 *
 * Guards against the owner's real personal data leaking into versioned files (ADR 0004, ADR 0016).
 * The private values (name, e-mail, phone, profile URLs, employers, institutions, issuers) come ONLY from
 * local sources that are never versioned, merged:
 *   1. CV_BUILDER_PRIVATE_DATA — a project file (cv.json) or a seed file anywhere on disk;
 *   2. the app's own project, <userData>/data/cv.json (Windows %APPDATA%\CV Builder, macOS
 *      ~/Library/Application Support/CV Builder, Linux ~/.config/CV Builder);
 *   3. the legacy git-ignored seed file in the project root, while it still exists.
 * They are searched in every file git would version. The values are never printed or written anywhere.
 *
 * Besides whole values, the distinctive words of employer and institution names (without qualifiers such as
 * "(part-time)") are matched as whole words, so a fragment such as one word of a company name in a comment is
 * caught too. Generic words (university, solutions, group…) are skipped; certificate issuers are mostly public
 * brands, so only their whole value counts.
 *
 * Self-test: the fictitious fixture (fixtures/cv-fixture.json) goes through the same extraction and search
 * and must be found in itself; if not, the scanner is broken and the check fails. With no private source on
 * this machine (a fresh clone) it warns and passes.
 *
 * `--history` (before publishing the repository): also scans every file version in every commit of every
 * branch, and all commit messages, for the same values. Reports blob paths and commit ids, never values.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const root = process.cwd();
const FIXTURE = join('fixtures', 'cv-fixture.json');
const BINARY = /\.(png|jpe?g|gif|ico|icns|ttf|otf|woff2?|pdf|docx|zip)$/i;

function appProjectPath() {
  const base =
    process.platform === 'win32'
      ? (process.env.APPDATA ?? join(homedir(), 'AppData', 'Roaming'))
      : process.platform === 'darwin'
        ? join(homedir(), 'Library', 'Application Support')
        : (process.env.XDG_CONFIG_HOME ?? join(homedir(), '.config'));
  return join(base, 'CV Builder', 'data', 'cv.json');
}

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
}

/** Words too common in organization names to identify one (en, es, pt). */
const GENERIC_WORDS = new Set(
  (
    'university universidad universidade national nacional instituto institute institution technology ' +
    'technologies tecnologia tecnologias tecnologica tecnológica solutions soluciones soluções software ' +
    'systems sistemas services servicios serviços consulting consultores consultoria company compañía ' +
    'companhia empresa empresas group grupo global international internacional digital academy academia ' +
    'school escuela escola college colegio center centre centro foundation fundación fundação limited ' +
    'private privada privado public pública público publica publico catholic católica catolica federal ' +
    'regional studies estudios estudos sciences ciencias ciências engineering ingeniería ingenieria ' +
    'engenharia professional profesional business negocios training formación formacion capacitación ' +
    'capacitacion online learning network networks partners remote freelance independent independiente ' +
    'superior technical técnica tecnica técnico tecnico development desarrollo desenvolvimento association ' +
    'asociación asociacion associação corporation corporación corporacion holding holdings latam americas ' +
    'america andina andino agency agencia agência studio estudio inc. s.a.c. s.r.l.'
  ).split(' '),
);

/** Identifying strings of a CV, in the seed format (v1) or the app's project format (v2+), lower-cased. */
function identifyingValues(data) {
  const values = new Set();
  const words = new Set();
  const addWords = (text) => {
    for (const word of text.toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
      if (word.length >= 6 && !GENERIC_WORDS.has(word)) words.add(word);
    }
  };
  const add = (value) => {
    if (typeof value !== 'string') return;
    const v = value.trim();
    if (v.length >= 5) values.add(v.toLowerCase());
  };
  // A plain string or a localized { en, es, pt } object.
  const addText = (value, withoutQualifier = false, organization = false) => {
    const texts = value && typeof value === 'object' ? Object.values(value) : [value];
    for (const text of texts) {
      add(text);
      if (organization && typeof text === 'string') addWords(text.split(/[(/]/)[0] ?? '');
      // Company names without qualifiers, e.g. "Acme (part-time)" → "Acme".
      if (withoutQualifier && typeof text === 'string') add(text.split(/[(/]/)[0]);
    }
  };

  const person = data.person ?? data.profile ?? {};
  add(person.name);
  for (const part of String(person.name ?? '').split(/\s+/)) if (part.length >= 7) add(part); // surnames; avoids common first names
  add(person.email);
  add(person.phone);
  for (const link of person.links ?? []) add(String(link.url ?? '').replace(/^https?:\/\/(www\.)?/, ''));
  addText(data.metadata?.author);

  // Seed format.
  for (const entry of [...(data.experience ?? []), ...(data.earlierExperience ?? [])])
    addText(entry.company, true, true);
  for (const entry of data.education ?? []) addText(entry.institution, false, true);
  for (const cert of data.certifications ?? []) addText(cert.issuer);

  // Project format: sections → items → values keyed by field id.
  for (const section of Array.isArray(data.sections) ? data.sections : []) {
    for (const item of section.items ?? []) {
      const v = item.values ?? {};
      addText(v.company, true, true);
      addText(v.institution, false, true);
      addText(v.issuer);
    }
  }
  return { values, words };
}

function versionedFiles() {
  return execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], {
    cwd: root,
    encoding: 'utf8',
  })
    .split('\n')
    .filter((f) => f !== '' && f !== 'package-lock.json' && existsSync(join(root, f)));
}

/** Values match anywhere; organization words only as whole words (not inside a longer word). */
function matcher({ values, words }) {
  const wordPatterns = [...words].map(
    (w) =>
      new RegExp(`(?<![\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'u'),
  );
  return {
    size: values.size + words.size,
    hits(text) {
      let hits = 0;
      for (const value of values) if (text.includes(value)) hits++;
      for (const pattern of wordPatterns) if (pattern.test(text)) hits++;
      return hits;
    },
  };
}

function findIn(files, needles) {
  const findings = [];
  for (const file of files) {
    if (BINARY.test(file) || statSync(join(root, file)).size > 2_000_000) continue;
    const hits = needles.hits(readFileSync(join(root, file), 'utf8').toLowerCase());
    if (hits > 0) findings.push({ file, hits });
  }
  return findings;
}

// 1. Self-test with the fictitious fixture: extraction and search must work.
const fixtureNeedles = matcher(identifyingValues(readJson(join(root, FIXTURE))));
const fixtureHits = findIn([FIXTURE], fixtureNeedles)[0]?.hits ?? 0;
if (fixtureNeedles.size < 5 || fixtureHits !== fixtureNeedles.size) {
  console.error(
    `check:privacy — SELF-TEST FAILED: ${String(fixtureHits)} of ${String(fixtureNeedles.size)} fixture values ` +
      `found in ${FIXTURE}. The scanner is broken; fix scripts/check-privacy.mjs before committing.`,
  );
  process.exit(1);
}

// 2. Private values from the local sources.
const sources = [
  {
    label: 'CV_BUILDER_PRIVATE_DATA',
    path: process.env.CV_BUILDER_PRIVATE_DATA,
  },
  { label: 'app data', path: appProjectPath() },
  { label: 'legacy seed', path: join(root, 'cv-seed.json') },
].filter((s) => typeof s.path === 'string' && s.path !== '' && existsSync(s.path));

if (sources.length === 0) {
  console.warn(
    'check:privacy — WARNING: no private data on this machine (app data folder or CV_BUILDER_PRIVATE_DATA), ' +
      'so nothing real was compared. Self-test passed.',
  );
  process.exit(0);
}

const values = new Set();
const words = new Set();
for (const source of sources) {
  let found;
  try {
    found = identifyingValues(readJson(source.path));
  } catch {
    console.error(`check:privacy — could not read the ${source.label} file as JSON.`);
    process.exit(1);
  }
  if (found.values.size === 0) {
    console.error(
      `check:privacy — no identifying values found in the ${source.label} file (format changed?).`,
    );
    process.exit(1);
  }
  for (const v of found.values) values.add(v);
  for (const w of found.words) words.add(w);
}
const needles = matcher({ values, words });

const from = sources.map((s) => s.label).join(' + ');

// 3a. Whole history (opt-in).
if (process.argv.includes('--history')) {
  const git = (args, input) => execFileSync('git', args, { cwd: root, input, maxBuffer: 1024 * 1024 * 1024 });
  const blobs = new Map(); // sha → first path seen
  for (const line of git(['rev-list', '--objects', '--all']).toString('utf8').split('\n')) {
    const [sha, ...rest] = line.split(' ');
    const path = rest.join(' ');
    if (!sha || path === '' || blobs.has(sha)) continue;
    if (BINARY.test(path) || path.endsWith('package-lock.json')) continue;
    blobs.set(sha, path);
  }
  // Trees and commits listed with a path are filtered by `cat-file --batch-check` below.
  const kinds = git(['cat-file', '--batch-check'], [...blobs.keys()].join('\n') + '\n')
    .toString('utf8')
    .split('\n');
  const leaks = [];
  for (const row of kinds) {
    const [sha, type, size] = row.split(' ');
    if (type !== 'blob' || Number(size) > 2_000_000) continue;
    const text = git(['cat-file', 'blob', sha]).toString('utf8').toLowerCase();
    const hits = needles.hits(text);
    if (hits > 0) leaks.push(`  ${blobs.get(sha)} (blob ${sha.slice(0, 10)}): ${String(hits)} match(es)`);
  }
  const commits = git(['log', '--all', '--format=%H%x00%B%x01']).toString('utf8').split('\x01');
  for (const entry of commits) {
    const [sha, message] = entry.trim().split('\0');
    if (!sha || message === undefined) continue;
    const text = message.toLowerCase();
    const hits = needles.hits(text);
    if (hits > 0) leaks.push(`  commit message ${sha.slice(0, 10)}: ${String(hits)} match(es)`);
  }
  if (leaks.length === 0) {
    console.log(
      `check:privacy --history — OK (${String(blobs.size)} file versions and ${String(commits.length - 1)} ` +
        `commit messages scanned against ${from}).`,
    );
    process.exit(0);
  }
  console.error(`check:privacy --history — private CV data (${from}) found in the git history:`);
  for (const leak of leaks) console.error(leak);
  console.error('Rewrite or squash that history before publishing. The matched values are not printed.');
  process.exit(1);
}

// 3b. Files git would version now.
const files = versionedFiles();
const findings = findIn(files, needles);
if (findings.length === 0) {
  console.log(
    `check:privacy — OK (${String(files.length)} files scanned against ${from}; self-test passed).`,
  );
  process.exit(0);
}
console.error(`check:privacy — private CV data (${from}) found in versioned files:`);
for (const f of findings) console.error(`  ${f.file}: ${String(f.hits)} match(es)`);
console.error(
  'Replace it with fictitious data (see fixtures/cv-fixture.json). The matched values are not printed.',
);
process.exit(1);
