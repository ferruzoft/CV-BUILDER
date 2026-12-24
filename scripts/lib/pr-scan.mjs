/**
 * Red flags in a change someone else sends (a pull request, a branch): what the `security-audit` skill reads first in
 * its pull-request mode (ADR 0034). Pure: it reads a unified diff as text and never runs the change's code — reviewing
 * must not execute what is being reviewed.
 *
 * It finds patterns, not proof: every flag is a place a person reads with the context the skill gives. Severity says how
 * much a flag would matter if it were what it looks like.
 */

/** @typedef {'high' | 'medium' | 'low'} Severity */
/** @typedef {{ rule: string, severity: Severity, file: string, line: number | null, text: string, why: string }} Flag */

/** Patterns searched in ADDED lines of source files. */
const LINE_RULES = [
  // Reaching the network (the app is offline by design, ADR 0005).
  {
    rule: 'network',
    severity: 'high',
    re: /\b(fetch\s*\(|XMLHttpRequest|WebSocket\s*\(|EventSource\s*\(|net\.request\s*\(|https?\.(request|get)\s*\(|require\(\s*['"](https?|net|dgram|tls)['"]\s*\)|from\s+['"](node:)?(https?|net|dgram|tls)['"]|axios|got\s*\(|navigator\.sendBeacon|RTCPeerConnection|WebTransport|dns-prefetch|preconnect|resolveHost)/,
    why: 'Network access: CV Builder never talks to the internet; any request could send the user’s data away.',
  },
  {
    rule: 'remote-url',
    severity: 'medium',
    re: /['"`](https?|wss?|ftp):\/\/(?!(www\.)?(example\.(com|org)|localhost|127\.0\.0\.1)(?=[/:'"`]|$))[^'"`\s]+/,
    why: 'A remote address in code: check it is documentation or a link the user opens, never something loaded.',
  },
  // Running code or programs.
  {
    rule: 'code-execution',
    severity: 'high',
    re: /\b(eval\s*\(|new\s+Function\s*\(|vm\.(runIn|compile)|child_process|execSync\s*\(|execFile(Sync)?\s*\(|spawn(Sync)?\s*\(|\.exec\s*\(\s*['"`]|process\.binding|setTimeout\s*\(\s*['"`]|setInterval\s*\(\s*['"`])/,
    why: 'Runs code or a program: allowed only in developer scripts, never in the app’s own code.',
  },
  {
    rule: 'shell',
    severity: 'high',
    re: /\bshell\.(openExternal|openPath|showItemInFolder|trashItem)\s*\(/,
    why: 'Opens something outside the app: it must go through the existing checked helpers (https/mailto only).',
  },
  {
    rule: 'dynamic-import',
    severity: 'medium',
    re: /\b(require|import)\s*\(\s*((?!['"`])[^)]|`[^`]*\$\{)/,
    why: 'Loads a module whose name is computed: what will it load?',
  },
  // Weakening Electron's security baseline (ADR 0005).
  {
    rule: 'electron-baseline',
    severity: 'high',
    re: /\b(nodeIntegration(InWorker|InSubFrames)?\s*:\s*true|contextIsolation\s*:\s*false|sandbox\s*:\s*false|webSecurity\s*:\s*false|allowRunningInsecureContent\s*:\s*true|experimentalFeatures\s*:\s*true|enableBlinkFeatures|webviewTag\s*:\s*true|<webview|enableRemoteModule|nodeIntegrationInSubFrames)/,
    why: 'Weakens the renderer’s isolation: sandbox, context isolation and no Node in pages are not negotiable.',
  },
  {
    rule: 'electron-guards',
    severity: 'high',
    re: /\b(setPermissionRequestHandler|setPermissionCheckHandler|setWindowOpenHandler|will-navigate|will-attach-webview|onBeforeRequest|onHeadersReceived|registerSchemesAsPrivileged|protocol\.(handle|register\w*)|setContentProtection|ignoreCertificateErrors|certificate-error|setCertificateVerifyProc|appendSwitch|setWebRTCIPHandlingPolicy|setProxy|setSpellChecker\w*|disconnectFromNetwork)\b/,
    why: 'Touches a guard that decides what pages may do or load: read the whole function, not only the line.',
  },
  {
    rule: 'csp',
    severity: 'high',
    re: /('unsafe-eval'|'unsafe-hashes'|'wasm-unsafe-eval'|Content-Security-Policy|connect-src|script-src|default-src)/,
    why: 'Changes the Content-Security-Policy: no remote origins, no eval.',
  },
  {
    rule: 'ipc-surface',
    severity: 'medium',
    re: /\b(contextBridge\.exposeInMainWorld|ipcRenderer\.(send|invoke|on|sendSync)|ipcMain\.(handle|on)|webContents\.send)\b/,
    why: 'Changes what pages may ask the main process: one typed function per capability, validated both ways (ipc-channel skill).',
  },
  // Hiding what the code does.
  {
    rule: 'obfuscation',
    severity: 'high',
    re: /(\\x[0-9a-f]{2}){6,}|(\\u[0-9a-f]{4}){6,}|String\.fromCharCode\s*\((\s*\d+\s*,){5,}|\batob\s*\(|\bBuffer\.from\s*\([^)]*['"]base64['"]|[A-Za-z0-9+/]{160,}={0,2}/i,
    why: 'Encoded or hidden text in code: what does it decode to?',
  },
  // Writing outside the folders the app owns.
  {
    rule: 'file-system',
    severity: 'medium',
    re: /\b(writeFile(Sync)?|appendFile(Sync)?|rm(Sync)?|rmdir(Sync)?|unlink(Sync)?|rename(Sync)?|copyFile(Sync)?|createWriteStream|chmod(Sync)?|symlink(Sync)?)\s*\(/,
    why: 'Writes or deletes files: only inside folders main owns, through the path guards (path-guard.ts).',
  },
  {
    rule: 'secret-or-telemetry',
    severity: 'medium',
    re: /\b(api[_-]?key|client[_-]?secret|password|telemetry|analytics|sentry|mixpanel|segment\.io|google-analytics)\b/i,
    why: 'Mentions secrets or telemetry: the app has neither.',
  },
];

/** Files whose every change matters, whatever the line says. */
const FILE_RULES = [
  {
    rule: 'repository-guards',
    severity: 'high',
    re: /^(\.claude\/(settings(\.local)?\.json|hooks\/)|\.githooks\/|scripts\/(check-privacy|install-git-hooks|security-scan|lib\/pr-scan)\.mjs|\.gitignore$|\.gitattributes$|\.gitmodules$|\.npmrc$|\.nvmrc$|\.vscode\/|\.husky\/)/,
    why: 'Changes a guard of the repository or something that runs by itself (privacy check, git hooks, this scanner, Claude’s deny rules and hooks, ignored files, submodules, npm settings, editor tasks).',
  },
  {
    rule: 'ci-workflow',
    severity: 'high',
    re: /^(\.github\/(workflows|actions)\/|\.gitlab-ci\.yml$|azure-pipelines\.yml$|\.circleci\/)/,
    why: 'Adds automation that would run on a server: this project has no remote CI by decision; a workflow can leak secrets.',
  },
  {
    rule: 'security-core',
    severity: 'high',
    re: /^src\/(main\/(security|ipc|path-guard|app-protocol|file-dialogs)\.ts|shared\/(csp|ipc-contract|ipc-channels|url-policy)\.ts|preload\/)/,
    why: 'Changes a file that enforces the security baseline: read the whole diff of it.',
  },
  {
    rule: 'build-config',
    severity: 'medium',
    re: /^(electron-builder(\.[\w-]+)?\.yml|scripts\/build-portable\.mjs|electron\.vite\.config\.ts|build\/|vite\.config|(vitest|playwright)\.config|tsconfig.*\.json$)/,
    why: 'Changes how the app is built or packaged (fuses, files shipped, installer scripts).',
  },
  {
    rule: 'claude-instructions',
    severity: 'medium',
    re: /((^|\/)(CLAUDE(\.local)?|AGENTS)\.md$|^\.mcp\.json$|^\.claude\/)/,
    why: 'Changes instructions an AI assistant follows in this repository: could steer it to skip a check.',
  },
];

/** The scanner's own files hold every pattern it looks for: they are reported as a whole (above), not line by line. */
const SELF = /^scripts\/(lib\/pr-scan|security-scan)\.mjs$/;

/** Code and configuration, and files without an extension (hooks and scripts often have none). */
const SOURCE =
  /(\.(m?[jt]sx?|cjs|cts|mts|json|ya?ml|html?|css|sh|ps1|psm1|cmd|bat|nsh|py|vbs|rb|pl)|(^|\/)[^./]+)$/i;
/** Binary files expected in these places (pictures and videos of the manual, fonts, icons) — and only of these kinds. */
const EXPECTED_BINARY =
  /^(docs\/manual\/(images|videos)\/|resources\/fonts\/|build\/icons?\/|build\/icon\.|tests\/e2e\/.*-snapshots\/)/;
const BINARY_KIND = /\.(webp|png|jpe?g|gif|ico|icns|mp4|ttf|otf|woff2?)$/i;

/** `"a/src/main/export\303\241.ts"` (git's quoting of unusual names) → `a/src/main/exportá.ts`. */
function unquote(path) {
  if (!path.startsWith('"')) return path;
  const inner = path.slice(1, -1).replace(/\\(["\\tn])/g, (_, c) => ({ t: '\t', n: '\n' })[c] ?? c);
  const bytes = [];
  for (let i = 0; i < inner.length; i++) {
    const octal = /^\\([0-7]{3})/.exec(inner.slice(i));
    if (octal) {
      bytes.push(parseInt(octal[1], 8));
      i += 3;
    } else bytes.push(...Buffer.from(inner[i], 'utf8'));
  }
  return Buffer.from(bytes).toString('utf8');
}

/**
 * The paths of a `diff --git` header, also when git quotes them (names with accents or spaces). Returns null for a line
 * that is not a header.
 */
function headerPaths(raw) {
  const m = /^diff --git ("a\/(?:[^"\\]|\\.)*"|a\/\S+) ("b\/(?:[^"\\]|\\.)*"|b\/.+)$/.exec(raw);
  if (m) return [unquote(m[1] ?? '').replace(/^"?a\//, ''), unquote(m[2] ?? '').replace(/^"?b\//, '')];
  // Unquoted names with spaces ("a/my file.ts b/my file.ts"): the two halves are the same path.
  const rest = raw.slice('diff --git '.length);
  const half = (rest.length - 1) / 2;
  const same = rest.slice(2, half);
  return Number.isInteger(half) && rest === `a/${same} b/${same}` ? [same, same] : null;
}

/**
 * Arguments of `npm run security:scan -- [range] [--strict] [--out file]`. The range defaults to origin/main...HEAD.
 */
export function parseArgs(argv) {
  const strict = argv.includes('--strict');
  const outAt = argv.indexOf('--out');
  const out = outAt >= 0 ? argv[outAt + 1] : undefined;
  const range =
    argv.find((a, i) => !a.startsWith('--') && (outAt < 0 || i !== outAt + 1)) ?? 'origin/main...HEAD';
  return { range, strict, out };
}

/**
 * @param {string} diff  A unified diff (`git diff --no-color base...head`).
 * @returns {{ flags: Flag[], files: { path: string, status: string }[] }}
 */
export function scanDiff(diff) {
  /** @type {Flag[]} */
  const flags = [];
  /** @type {{ path: string, status: string }[]} */
  const files = [];
  let file = '';
  let line = 0;
  let inHunk = false;
  let inPackageJson = false;
  let section = '';

  const flag = (rule, severity, text, why, at = line) => {
    flags.push({ rule, severity, file, line: at, text: text.trim().slice(0, 200), why });
  };

  for (const raw of diff.replace(/\r\n/g, '\n').split('\n')) {
    const paths = raw.startsWith('diff --git ') ? headerPaths(raw) : null;
    if (raw.startsWith('diff --git ')) {
      inHunk = false;
      if (!paths) {
        // A header the scan cannot read (another prefix, an odd quoting): its lines must not be credited elsewhere.
        file = '';
        flag(
          'unparsed-diff',
          'high',
          raw,
          'A file header the scan cannot read: read this file by hand.',
          null,
        );
        continue;
      }
      const [before, after] = paths;
      file = after;
      files.push({ path: file, status: 'modified' });
      inPackageJson = /(^|\/)package\.json$/.test(file);
      section = '';
      // Both names: renaming a guard out of its place is as much a change to it as editing it.
      for (const r of FILE_RULES)
        if (r.re.test(after) || r.re.test(before))
          flag(r.rule, r.severity, before === after ? after : `${before} → ${after}`, r.why, null);
      continue;
    }
    const current = files[files.length - 1];
    if (!inHunk && current && /^new file mode/.test(raw)) current.status = 'added';
    if (!inHunk && current && /^deleted file mode/.test(raw)) current.status = 'deleted';
    if (!inHunk && current && /^rename from /.test(raw)) current.status = 'renamed';
    if (!inHunk && current && /^Binary files /.test(raw)) {
      current.status = `${current.status} (binary)`;
      if (!(EXPECTED_BINARY.test(file) && BINARY_KIND.test(file)))
        flag(
          'binary',
          'high',
          file,
          'A binary file outside the places pictures, videos and fonts live: what is it?',
          null,
        );
      continue;
    }
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)/.exec(raw);
    if (hunk) {
      line = Number(hunk[1]) - 1;
      inHunk = true;
      continue;
    }
    // `+++ b/…` and `--- a/…` are headers only before the first hunk: inside it, `++n` is an added line `+n`.
    if (!inHunk) continue;
    if (raw.startsWith('-')) continue;
    if (!raw.startsWith('+')) {
      if (raw.startsWith(' ')) line += 1;
      continue;
    }
    line += 1;
    const text = raw.slice(1);
    if (file === '') {
      flag(
        'unparsed-diff',
        'high',
        text,
        'An added line the scan cannot place in a file: read the diff by hand.',
      );
      continue;
    }

    // package.json: which block is this line in? (dependencies, scripts…)
    if (inPackageJson) {
      const opened = /^\s*"(\w+)"\s*:\s*\{/.exec(text);
      if (opened) section = opened[1] ?? '';
      const defines = !opened && /^\s*"[^"]+"\s*:/.test(text);
      if (!defines) {
        // An opening or closing brace: nothing to judge.
      } else if (/^\s*"(preinstall|install|postinstall|prepare|prepublish|prepack|postpack)"\s*:/.test(text))
        flag(
          'install-script',
          'high',
          text,
          'A script npm runs by itself on install: it runs on every contributor’s computer.',
        );
      else if (/dependencies$/i.test(section))
        flag(
          'dependency',
          /"(git\+|git:|github:|https?:|file:|link:)/.test(text) ? 'high' : 'medium',
          text,
          'A new or changed dependency: who publishes it, is the name a near-copy of a known one (typosquatting), what does it run on install? Follow deps-upgrade.',
        );
      else if (section === 'scripts')
        flag('npm-script', 'medium', text, 'A changed npm script: what does it run?');
    }
    if (/(^|\/)package-lock\.json$/.test(file)) {
      if (/"resolved"\s*:\s*"(?!https:\/\/registry\.npmjs\.org\/)/.test(text))
        flag(
          'lockfile-source',
          'high',
          text,
          'A package resolved from somewhere other than the npm registry.',
        );
      if (/"hasInstallScript"\s*:\s*true/.test(text))
        flag(
          'lockfile-install-script',
          'medium',
          text,
          'A package in the lock file that runs a script when installed.',
        );
      continue;
    }
    if (!SOURCE.test(file) || SELF.test(file)) continue;
    if (text.length > 400 && !/\.(json|md|ya?ml)$/i.test(file))
      flag(
        'long-line',
        'medium',
        text,
        'A very long line of code: generated or minified code does not belong in the sources.',
      );
    for (const r of LINE_RULES) if (r.re.test(text)) flag(r.rule, r.severity, text, r.why);
  }
  return { flags, files };
}

const ORDER = { high: 0, medium: 1, low: 2 };

/** The flags as a Markdown report for the skill's review notes. */
export function formatReport(result, range) {
  const lines = [`# Security scan of ${range}`, '', `${String(result.files.length)} file(s) changed.`, ''];
  if (result.flags.length === 0) {
    lines.push('No red flags found. Still read the whole diff: the scan only knows patterns.');
    return `${lines.join('\n')}\n`;
  }
  const sorted = [...result.flags].sort(
    (a, b) => ORDER[a.severity] - ORDER[b.severity] || a.file.localeCompare(b.file),
  );
  for (const severity of ['high', 'medium', 'low']) {
    const group = sorted.filter((f) => f.severity === severity);
    if (group.length === 0) continue;
    lines.push(`## ${severity} (${String(group.length)})`, '');
    for (const f of group) {
      lines.push(`- **${f.rule}** — \`${f.file}${f.line === null ? '' : `:${String(f.line)}`}\`: ${f.why}`);
      if (f.text !== f.file) lines.push(`  \`${f.text.replace(/`/g, "'")}\``);
    }
    lines.push('');
  }
  return `${lines.join('\n')}\n`;
}
