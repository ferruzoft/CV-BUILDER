#!/usr/bin/env node
/**
 * npm run check:privacy  (also the first step of `npm run verify`)
 *
 * Guards against real personal data leaking into versioned files (ADR 0004).
 * It reads the git-ignored cv-seed.json ONLY IF it exists locally, extracts identifying strings
 * (name, e-mail, phone, profile URLs, companies, institutions, issuers) and searches for them in
 * every file git would version (tracked + untracked-but-not-ignored). The list of strings is never
 * written anywhere. Without a local seed (other machines), the check is skipped.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const seedPath = join(root, 'cv-seed.json');

if (!existsSync(seedPath)) {
  console.log('check:privacy — no local cv-seed.json, skipped.');
  process.exit(0);
}

const seed = JSON.parse(readFileSync(seedPath, 'utf8').replace(/^\uFEFF/, ''));
const needles = new Set();
const add = (value) => {
  if (typeof value !== 'string') return;
  const v = value.trim();
  if (v.length >= 5) needles.add(v.toLowerCase());
};
const addLocalized = (value) => {
  if (value && typeof value === 'object') Object.values(value).forEach(add);
  else add(value);
};

const person = seed.person ?? {};
add(person.name);
for (const part of String(person.name ?? '').split(/\s+/)) if (part.length >= 7) add(part); // surnames; avoids common first names
add(person.email);
add(person.phone);
for (const link of person.links ?? []) add(String(link.url ?? '').replace(/^https?:\/\/(www\.)?/, ''));
for (const entry of [...(seed.experience ?? []), ...(seed.earlierExperience ?? [])]) {
  addLocalized(entry.company);
  // Company names without qualifiers, e.g. "Acme (part-time)" → "Acme".
  for (const text of Object.values(entry.company ?? {})) add(String(text).split(/[(/]/)[0]);
}
for (const entry of seed.education ?? []) addLocalized(entry.institution);
for (const cert of seed.certifications ?? []) add(cert.issuer);

const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], {
  cwd: root,
  encoding: 'utf8',
})
  .split('\n')
  .filter((f) => f !== '' && f !== 'package-lock.json' && existsSync(join(root, f)));

const BINARY = /\.(png|jpe?g|gif|ico|icns|ttf|otf|woff2?|pdf|docx|zip)$/i;
const findings = [];
for (const file of files) {
  if (BINARY.test(file) || statSync(join(root, file)).size > 2_000_000) continue;
  const text = readFileSync(join(root, file), 'utf8').toLowerCase();
  let hits = 0;
  for (const needle of needles) if (text.includes(needle)) hits++;
  if (hits > 0) findings.push({ file, hits });
}

if (findings.length === 0) {
  console.log(`check:privacy — OK (${files.length} files scanned against the local seed).`);
  process.exit(0);
}
console.error('check:privacy — personal data from cv-seed.json found in versioned files:');
for (const f of findings) console.error(`  ${f.file}: ${f.hits} match(es)`);
console.error(
  'Replace it with fictitious data (see fixtures/cv-fixture.json). The matched values are not printed.',
);
process.exit(1);
