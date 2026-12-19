#!/usr/bin/env node
/**
 * Skill routing eval: does a real user phrase make Claude invoke the right project skill?
 *
 * For each query in skill-triggers.json, starts a FRESH `claude -p` session in plan mode (read-only:
 * nothing can be edited), watches the stream for the first `Skill` tool call among the first top-level
 * tool calls, and stops the session as soon as it knows. Each query runs `--runs` times (default 2),
 * because a skill that triggers once in two runs is not reliable.
 *
 * Subagents are disallowed: routing is decided by the main agent, and Explore subagents reading the whole
 * repo made each run expensive. Reaching the account's usage limit aborts the eval (exit 2) instead of
 * counting as "none".
 *
 * Cost: every run is a real session. Run it after changing a description, not on every commit.
 *
 * Usage: node .claude/evals/run-trigger-evals.mjs [--runs 2] [--parallel 2] [--only <substring>]
 *                                                  [--log <dir>]   (raw stream per run, for debugging)
 * Expectation "none" means: no project skill should be invoked.
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const runs = Number(opt('runs', '2'));
const parallel = Number(opt('parallel', '2'));
const only = opt('only', '');
const logDir = opt('log', '');
const MAX_TOOL_CALLS = 12;
const TIMEOUT_MS = 120_000;

const projectSkills = new Set([
  'phase-workflow',
  'verify',
  'write-tests',
  'export-pipeline',
  'theme-authoring',
  'ipc-channel',
  'deps-upgrade',
  'review',
]);
const cases = JSON.parse(readFileSync(join(here, 'skill-triggers.json'), 'utf8')).filter((c) =>
  c.query.includes(only),
);

function kill(child) {
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F']);
  else child.kill('SIGKILL');
}

/** Resolves with the first project skill invoked, or 'none'. */
let runCounter = 0;
function runOnce(query) {
  const runId = ++runCounter;
  return new Promise((resolve) => {
    const child = spawn(
      'claude',
      [
        '-p',
        '--permission-mode',
        'plan',
        // Headless sessions cannot answer the permission prompt that loading a skill may raise.
        '--allowedTools',
        'Skill',
        '--disallowedTools',
        'Agent',
        '--output-format',
        'stream-json',
        '--verbose',
      ],
      { cwd: root, shell: true, env: { ...process.env, CV_BUILDER_SEED_AUTODETECT: '0' } },
    );
    // The prompt goes through stdin: no shell quoting problems with ¿, ñ or quotes on Windows.
    child.stdin.end(query);
    let buffer = '';
    let raw = '';
    let toolCalls = 0;
    let done = false;
    const finish = (result) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      kill(child);
      if (logDir) {
        mkdirSync(logDir, { recursive: true });
        writeFileSync(join(logDir, `run-${String(runId)}.jsonl`), raw);
      }
      resolve(result);
    };
    const timer = setTimeout(() => finish('none (timeout)'), TIMEOUT_MS);
    child.stdout.on('data', (chunk) => {
      buffer += chunk.toString();
      if (logDir) raw += chunk.toString();
      let nl;
      while ((nl = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (!line.startsWith('{')) continue;
        let event;
        try {
          event = JSON.parse(line);
        } catch {
          continue;
        }
        if (event.type === 'result') {
          const text = String(event.result ?? '');
          return finish(/hit your limit|usage limit|rate limit/i.test(text) ? 'error (limit)' : 'none');
        }
        if (event.type !== 'assistant' || event.parent_tool_use_id) continue;
        for (const block of event.message?.content ?? []) {
          if (block.type !== 'tool_use') continue;
          toolCalls++;
          if (block.name === 'Skill') {
            const name = String(block.input?.skill ?? block.input?.name ?? '').replace(/^.*:/, '');
            if (projectSkills.has(name)) return finish(name);
          }
          if (toolCalls >= MAX_TOOL_CALLS) return finish('none');
        }
      }
    });
    child.on('exit', () => finish('none'));
  });
}

const jobs = cases.flatMap((c) => Array.from({ length: runs }, () => c));
const results = new Map(cases.map((c) => [c.query, []]));
let next = 0;
async function worker() {
  while (next < jobs.length) {
    const c = jobs[next++];
    const got = await runOnce(c.query);
    if (got.startsWith('error')) {
      console.error(`\nAborted: ${got} — rerun later; results so far are not meaningful.`);
      process.exit(2);
    }
    results.get(c.query).push(got);
    process.stderr.write(`· ${got.padEnd(16)} ← ${c.query.slice(0, 70)}\n`);
  }
}
await Promise.all(Array.from({ length: Math.min(parallel, jobs.length) }, worker));

let passed = 0;
console.log('\nRESULTS');
for (const c of cases) {
  const got = results.get(c.query);
  const ok = got.filter((g) => c.expect.includes(g.replace(/ \(timeout\)$/, ''))).length;
  const pass = ok === got.length;
  if (pass) passed++;
  console.log(`${pass ? 'PASS' : 'FAIL'}  [${got.join(', ')}]  expect ${c.expect.join('|')}  — ${c.query}`);
}
console.log(`\n${passed}/${cases.length} queries routed correctly in all ${runs} runs`);
process.exit(passed === cases.length ? 0 : 1);
