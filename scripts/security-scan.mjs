#!/usr/bin/env node
/**
 * Red flags in a change someone else sends (ADR 0034; `security-audit` skill, pull-request mode):
 *
 *   npm run security:scan -- <base>...<head> [--strict] [--out report.md]
 *
 * It only reads `git diff`: nothing of the change is installed, built or run. `--strict` exits 1 when a high flag
 * is found. Default range: origin/main...HEAD.
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { formatReport, parseArgs, scanDiff } from './lib/pr-scan.mjs';

const { range, strict, out } = parseArgs(process.argv.slice(2));

let diff;
try {
  // Options the reviewed repository cannot change: the a/ b/ prefixes the scan reads, unquoted names, and no text
  // conversion or external diff program (a .gitattributes in the change could otherwise hide or rewrite content).
  diff = execFileSync(
    'git',
    [
      '-c',
      'core.quotePath=false',
      'diff',
      '--no-color',
      '--no-ext-diff',
      '--no-textconv',
      '--src-prefix=a/',
      '--dst-prefix=b/',
      '--find-renames',
      range,
    ],
    { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 },
  );
} catch (error) {
  console.error(`git diff ${range} failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(2);
}
const result = scanDiff(diff);
const report = formatReport(result, range);
if (out) writeFileSync(out, report, 'utf8');
process.stdout.write(report);
const high = result.flags.filter((f) => f.severity === 'high').length;
process.exit(strict && high > 0 ? 1 : 0);
