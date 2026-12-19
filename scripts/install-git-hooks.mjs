#!/usr/bin/env node
/**
 * `npm install` runs this (the "prepare" script): it points git at .githooks/, whose pre-commit hook runs
 * check:privacy. Outside a git checkout (an archive, a CI cache) it does nothing.
 */
import { execFileSync } from 'node:child_process';
import { chmodSync } from 'node:fs';

try {
  execFileSync('git', ['rev-parse', '--is-inside-work-tree'], { stdio: 'ignore' });
  execFileSync('git', ['config', 'core.hooksPath', '.githooks'], { stdio: 'ignore' });
  // git ignores a hook that is not executable (macOS/Linux); a checkout may have lost the bit.
  if (process.platform !== 'win32') chmodSync('.githooks/pre-commit', 0o755);
} catch {
  // Not a git checkout, or git is not installed: nothing to install.
}
