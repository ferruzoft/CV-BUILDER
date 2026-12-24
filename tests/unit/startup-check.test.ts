import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checkStartup, MIN_FREE_BYTES } from '../../src/main/system/startup-check';
import { HELP_LINKS, messageLanguage, startupDialog } from '@shared/startup-messages';
import { evaluate, languageOf, satisfies } from '../../scripts/check-env.mjs';

/** What the app checks on someone's computer, and how it says it (backlog item 19, ADR 0028). */

const ROOT = resolve(__dirname, '../..');
let work: string;
let resources: string[];

beforeEach(() => {
  work = mkdtempSync(join(tmpdir(), 'cv-startup-'));
  resources = ['themes', 'fonts', 'kit'].map((name) => {
    const dir = join(work, name);
    mkdirSync(dir);
    writeFileSync(join(dir, 'x'), 'x');
    return dir;
  });
});
afterEach(() => {
  rmSync(work, { recursive: true, force: true });
});

describe('startup checks', () => {
  it('finds nothing on a healthy computer, and leaves no file behind', async () => {
    const data = join(work, 'data');
    expect(
      await checkStartup({ dataDir: data, resourceDirs: resources, freeBytes: MIN_FREE_BYTES * 10 }),
    ).toEqual([]);
    expect(readFileSync(join(work, 'themes', 'x'), 'utf8')).toBe('x');
    expect(readdirSync(data)).toEqual([]); // the write probe is gone
  });

  it('stops when the data folder cannot be written, and when the app files are missing', async () => {
    writeFileSync(join(work, 'data'), 'a file where the folder should be');
    rmSync(resources[1] ?? '', { recursive: true });
    const problems = await checkStartup({
      dataDir: join(work, 'data'),
      resourceDirs: resources,
      freeBytes: 0,
    });
    expect(problems.map((p) => [p.id, p.fatal])).toEqual([
      ['dataFolder', true],
      ['appFiles', true],
    ]);
    expect(problems[1]?.detail).toContain('fonts');
  });

  it('warns about a nearly full disk, after the fatal problems', async () => {
    const problems = await checkStartup({
      dataDir: join(work, 'data'),
      resourceDirs: [...resources, join(work, 'empty')],
      freeBytes: 50 * 1024 * 1024,
    });
    expect(problems.map((p) => [p.id, p.fatal, p.detail])).toEqual([
      ['appFiles', true, join(work, 'empty')],
      ['diskSpace', false, '50 MB free'],
    ]);
  });

  it('reads the real free space when none is given', async () => {
    const problems = await checkStartup({
      dataDir: join(work, 'data'),
      resourceDirs: resources,
      // No disk has this much free: the real statfs answer must give the warning (a failed read would not).
      minFreeBytes: Number.MAX_SAFE_INTEGER,
    });
    expect(problems.map((p) => p.id)).toEqual(['diskSpace']);
    expect(problems[0]?.detail).toMatch(/^\d+ MB free$/);
  });
});

describe('the messages', () => {
  it('speak Spanish or Portuguese when the first language is one of those, English otherwise (D23)', () => {
    expect(messageLanguage(['es-MX'])).toBe('es');
    expect(messageLanguage([null, 'pt_BR', 'en'])).toBe('pt');
    expect(messageLanguage(['fr-FR', 'es'])).toBe('en');
    expect(messageLanguage([undefined, ''])).toBe('en');
  });

  it('offer Continue only for warnings, and the official page that helps on this platform', () => {
    const data = startupDialog('dataFolder', true, 'C:\\x (EPERM)', 'es', 'win32');
    expect(data.buttons).toEqual({ quit: 'Salir', continue: null, help: 'Abrir la página de ayuda' });
    expect(data.helpUrl).toBe(HELP_LINKS.controlledFolders);
    expect(data.detail).toMatch(
      /^1\. .+\n2\. .+\n3\. .+Acceso controlado a carpetas.+\n\nDetalles: C:\\x \(EPERM\)$/s,
    );
    const onMac = startupDialog('dataFolder', true, '/x', 'en', 'darwin');
    expect(onMac.helpUrl).toBeNull();
    expect(onMac.detail).not.toContain('Controlled folder access');
    const disk = startupDialog('diskSpace', false, '50 MB free', 'pt', 'darwin');
    expect(disk.buttons.continue).toBe('Continuar');
    expect(disk.helpUrl).toBe(HELP_LINKS.macSpace);
    expect(startupDialog('diskSpace', false, '', 'en', 'linux').helpUrl).toBeNull();
    expect(startupDialog('appFiles', true, '', 'en', 'win32').detail).toContain('Uninstall CV Builder');
  });
});

describe('the developer preflight (building from source)', () => {
  const engines = { node: '>=22.12.0', npm: '>=10.0.0' };

  it('compares versions and picks the language', () => {
    expect(satisfies('22.12.0', '>=22.12.0')).toBe(true);
    expect(satisfies('24.1.0', '>=22.12.0')).toBe(true);
    expect(satisfies('22.11.9', '>=22.12.0')).toBe(false);
    expect(satisfies('', '>=1.0.0')).toBe(false);
    expect(languageOf('pt_BR.UTF-8')).toBe('pt');
    expect(languageOf('de_DE')).toBe('en');
  });

  it('says what to install, with official links and the PATH, in the system language', () => {
    expect(
      evaluate({ node: '24.14.0', npm: '11.11.0', engines, locale: 'en_US', platform: 'linux' }).ok,
    ).toBe(true);
    const old = evaluate({ node: '20.1.0', npm: '', engines, locale: 'es_MX', platform: 'win32' });
    expect(old.ok).toBe(false);
    const text = old.lines.join('\n');
    expect(text).toContain('Tienes Node.js 20.1.0');
    expect(text).toContain('No se encontró npm');
    expect(text).toContain('https://nodejs.org/en/download');
    expect(text).toContain('https://github.com/nvm-windows/nvm');
    expect(text).toContain('PATH');
    expect(
      evaluate({ node: '20.1.0', npm: '9.0.0', engines, locale: 'C', platform: 'darwin' }).lines.join('\n'),
    ).toContain('https://github.com/nvm-sh/nvm');
  });
});

describe('the installers refuse what Electron 45 cannot run', () => {
  it('Windows: the NSIS guard stops before installing on Windows older than 10, in three languages', () => {
    const nsh = readFileSync(resolve(ROOT, 'build/installer.nsh'), 'utf8');
    expect(nsh).toContain('!macro customInit');
    expect(nsh).toContain('${IfNot} ${AtLeastWin10}');
    expect(nsh).toContain('GetUserDefaultUILanguage');
    for (const text of ['necesita Windows 10', 'precisa do Windows 10', 'needs Windows 10'])
      expect(nsh).toContain(text);
    expect(nsh).toContain('Quit');
    // NSIS reads `/SD` only after the text; placed before it, the text is taken for a jump label and
    // the installer does not compile. A silent install must not wait for a click.
    const boxes = nsh.split('\n').filter((line) => line.trim().startsWith('MessageBox MB_OK|MB_ICONSTOP'));
    expect(boxes).toHaveLength(3);
    for (const box of boxes)
      expect(box.trimEnd()).toMatch(/^\s*MessageBox MB_OK\|MB_ICONSTOP ".*" \/SD IDOK$/);
    expect(readFileSync(resolve(ROOT, 'electron-builder.yml'), 'utf8')).toContain(
      'include: build/installer.nsh',
    );
  });

  it('Windows installer: an installed CV Builder is announced before it is replaced (ADR 0038)', () => {
    const nsh = readFileSync(resolve(ROOT, 'build/installer.nsh'), 'utf8');
    // Not in a silent install, and only once when Windows asks for administrator rights.
    expect(nsh).toMatch(
      /\$\{IfNot\} \$\{UAC_IsInnerInstance\}\s+\$\{AndIfNot\} \$\{Silent\}\s+!insertmacro tellAboutInstalled/,
    );
    // Older, same and newer, in the three languages; each says that what the person made stays.
    const macro = nsh.slice(nsh.indexOf('!macro tellAboutInstalled'), nsh.indexOf('!macro customPage'));
    const said = (start: string) => macro.split('\n').filter((line) => line.trim().startsWith(start));
    const texts = said('StrCpy $3 "').filter((line) => !line.includes('"$3$'));
    expect(texts).toHaveLength(9);
    for (const text of texts) expect(text).toContain('$5');
    // Installed for everyone, it is only replaced by another installation for everyone.
    expect(said('StrCpy $7 "')).toHaveLength(3);
    // Cancelling is the default over a newer version; a cancelled install says so to a script.
    const asks = nsh.split('\n').filter((line) => line.trim().startsWith('MessageBox MB_OKCANCEL'));
    expect(asks.map((line) => line.includes('MB_DEFBUTTON2'))).toEqual([true, false]);
    for (const ask of asks) expect(ask.trimEnd()).toMatch(/"\$3" \/SD IDOK IDOK goOnInstalling$/);
  });

  it('Windows installer: the app gets a folder of its own (SA-20261223-28; npm run check:update tries it)', () => {
    const nsh = readFileSync(resolve(ROOT, 'build/installer.nsh'), 'utf8');
    expect(nsh).toMatch(
      /\$\{If\} \$\{Silent\}\s+Call isOwnFolder\s+\$\{If\} \$0 = 0\s+SetErrorLevel 145\s+Quit/,
    );
    // Not a page of its own: with one in between, the folder page's button says "Next" and starts installing.
    expect(nsh).toContain('!define MUI_PAGE_CUSTOMFUNCTION_PRE useOwnFolder');
    expect(nsh).not.toMatch(/^\s*Page custom/m);
    for (const text of [
      'necesita una carpeta propia',
      'precisa de uma pasta própria',
      'needs a folder of its own',
    ])
      expect(nsh).toContain(text);
  });

  it('Linux: the packages declare every library the app loads (ADR 0041; npm run check:linux tries them)', () => {
    const yml = readFileSync(resolve(ROOT, 'electron-builder.yml'), 'utf8');
    const declared = (target: string) => {
      const list = new RegExp(`^${target}:\\n  depends:\\n((?:    - .+\\n)+)`, 'm').exec(yml)?.[1] ?? '';
      return [...list.matchAll(/^ {4}- (.+)$/gm)].map((m) => m[1]);
    };
    // Our lists replace electron-builder's: whatever an upgrade adds to its own must be added here too.
    const { default: FpmTarget } = createRequire(import.meta.url)(
      'app-builder-lib/out/targets/FpmTarget',
    ) as { default: { prototype: { getDefaultDepends(target: string): string[] } } };
    for (const target of ['deb', 'rpm']) {
      const theirs = FpmTarget.prototype.getDefaultDepends(target);
      expect(theirs.length).toBeGreaterThan(5);
      expect(declared(target)).toEqual(expect.arrayContaining(theirs));
    }
    expect(declared('deb')).toEqual(expect.arrayContaining(['libasound2t64 | libasound2', 'libgbm1']));
    expect(declared('rpm')).toEqual(
      expect.arrayContaining(['(alsa-lib or libasound2)', '(mesa-libgbm or libgbm1)']),
    );
  });

  it('Linux: the packages install in a folder without spaces (ADR 0041)', () => {
    // With a space, Chromium's fallback sandbox does not start and the app does not open on some systems.
    const commands = ['package.json', 'docker/linux/Dockerfile'].flatMap((file) =>
      [
        ...readFileSync(resolve(ROOT, file), 'utf8').matchAll(/electron-builder --linux (?!dir)[^&"\\]*/g),
      ].map((m) => m[0]),
    );
    expect(commands).toHaveLength(3);
    for (const command of commands) expect(command).toContain(' -c.productName=cv-builder ');
    expect(readFileSync(resolve(ROOT, 'electron-builder.yml'), 'utf8')).toMatch(
      /^linux:\n(?: .*\n)*? {2}desktop:\n {4}entry:\n {6}Name: CV Builder$/m,
    );
  });

  it('macOS: the app declares macOS 13 Ventura as its minimum', () => {
    expect(readFileSync(resolve(ROOT, 'electron-builder.yml'), 'utf8')).toMatch(
      /minimumSystemVersion: '13\.0'/,
    );
  });
});
