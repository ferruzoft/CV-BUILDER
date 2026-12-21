#!/usr/bin/env node
/**
 * Before `npm ci` / `npm install` and `npm run dev` (ADR 0028): checks the tools needed to BUILD CV Builder from
 * source — Node.js and npm, against package.json's `engines` — and says what to install, with official links, in
 * the system's language (Spanish, Portuguese, else English). People who only install the app need none of this:
 * the app carries its own runtime.
 *
 * Plain JavaScript without newer syntax, so it can report even on an old Node.js.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const LINKS = {
  node: 'https://nodejs.org/en/download',
  nvmWindows: 'https://github.com/nvm-windows/nvm',
  nvm: 'https://github.com/nvm-sh/nvm',
};

const TEXT = {
  en: {
    old: (tool, have, need) => `${tool} ${have} is installed, but CV Builder needs ${need}.`,
    missing: (tool, need) => `${tool} was not found; CV Builder needs ${need}.`,
    install: 'Install the current LTS version of Node.js (it includes npm):',
    manager: 'Or, to keep several versions, a version manager:',
    path:
      'Then close and reopen the terminal and run "node -v" and "npm -v". If they are still old or not found, the ' +
      'new Node.js folder is not first in the PATH environment variable: on Windows, Settings → System → About → ' +
      'Advanced system settings → Environment Variables → Path; on macOS and Linux, your shell profile (~/.zshrc, ~/.bashrc).',
    ok: (node, npm) => `Build tools OK: Node.js ${node}, npm ${npm}.`,
  },
  es: {
    old: (tool, have, need) => `Tienes ${tool} ${have}, pero CV Builder necesita ${need}.`,
    missing: (tool, need) => `No se encontró ${tool}; CV Builder necesita ${need}.`,
    install: 'Instala la versión LTS actual de Node.js (incluye npm):',
    manager: 'O, para tener varias versiones, un gestor de versiones:',
    path:
      'Después cierra y vuelve a abrir la terminal y ejecuta "node -v" y "npm -v". Si siguen siendo antiguos o no se ' +
      'encuentran, la carpeta del nuevo Node.js no está primero en la variable de entorno PATH: en Windows, ' +
      'Configuración → Sistema → Acerca de → Configuración avanzada del sistema → Variables de entorno → Path; en ' +
      'macOS y Linux, el perfil de tu shell (~/.zshrc, ~/.bashrc).',
    ok: (node, npm) => `Herramientas de compilación correctas: Node.js ${node}, npm ${npm}.`,
  },
  pt: {
    old: (tool, have, need) => `Você tem ${tool} ${have}, mas o CV Builder precisa de ${need}.`,
    missing: (tool, need) => `${tool} não foi encontrado; o CV Builder precisa de ${need}.`,
    install: 'Instale a versão LTS atual do Node.js (ela inclui o npm):',
    manager: 'Ou, para ter várias versões, um gerenciador de versões:',
    path:
      'Depois feche e abra de novo o terminal e execute "node -v" e "npm -v". Se continuarem antigos ou não forem ' +
      'encontrados, a pasta do novo Node.js não está primeiro na variável de ambiente PATH: no Windows, Configurações → ' +
      'Sistema → Sobre → Configurações avançadas do sistema → Variáveis de Ambiente → Path; no macOS e no Linux, o ' +
      'perfil do seu shell (~/.zshrc, ~/.bashrc).',
    ok: (node, npm) => `Ferramentas de compilação corretas: Node.js ${node}, npm ${npm}.`,
  },
};

/** Spanish or Portuguese when the system language is one of those, English otherwise. */
export function languageOf(locale) {
  const base = String(locale || '')
    .toLowerCase()
    .split(/[-_.]/)[0];
  return base === 'es' || base === 'pt' ? base : 'en';
}

function parse(version) {
  const m = /(\d+)\.(\d+)\.(\d+)/.exec(String(version || ''));
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** `true` when `version` satisfies a `>=x.y.z` range (the form package.json uses). */
export function satisfies(version, range) {
  const have = parse(version);
  const need = parse(range);
  if (!have || !need) return false;
  for (let i = 0; i < 3; i++) {
    if (have[i] !== need[i]) return have[i] > need[i];
  }
  return true;
}

/** The report: `ok` and the lines to print. */
export function evaluate({ node, npm, engines, locale, platform }) {
  const t = TEXT[languageOf(locale)];
  const lines = [];
  const needNode = engines.node || '>=0.0.0';
  const needNpm = engines.npm || '>=10.0.0';
  if (!satisfies(node, needNode)) lines.push(t.old('Node.js', node, needNode));
  if (!npm) lines.push(t.missing('npm', needNpm));
  else if (!satisfies(npm, needNpm)) lines.push(t.old('npm', npm, needNpm));
  if (lines.length === 0) return { ok: true, lines: [t.ok(node, npm || '?')] };
  lines.push(
    '',
    t.install,
    `  ${LINKS.node}`,
    t.manager,
    `  ${platform === 'win32' ? LINKS.nvmWindows : LINKS.nvm}`,
    '',
    t.path,
  );
  return { ok: false, lines };
}

function systemLocale() {
  return (
    process.env.LC_ALL ||
    process.env.LC_MESSAGES ||
    process.env.LANG ||
    (typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().locale : '') ||
    'en'
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  // npm describes itself to the scripts it runs: "npm/10.9.2 node/v24.14.0 win32 x64".
  // Anchored: under pnpm or yarn the agent starts with their own name (and "npm/?").
  const agent = /^npm\/(\d+\.\d+\.\d+)/.exec(process.env.npm_config_user_agent || '');
  const report = evaluate({
    node: process.versions.node,
    npm: agent ? agent[1] : '',
    engines: pkg.engines || {},
    locale: systemLocale(),
    platform: process.platform,
  });
  const out = report.ok ? console.log : console.error;
  for (const line of report.lines) out(line);
  if (!report.ok) process.exit(1);
}
