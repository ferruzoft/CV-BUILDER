import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import JSZip from 'jszip';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { exportThemePackage, importThemePackage, THEME_MARKER } from '../../src/main/themes/theme-package';
import { loadThemes } from '../../src/main/themes/theme-registry';
import { registerUserFonts } from '@core/themes/fonts';
import { addFontFamily, loadUserFonts } from '../../src/main/fonts/font-library';
import { loadTheme } from './core/helpers';

const BUILTIN = resolve(__dirname, '../../themes');
let work: string;
let userDir: string;

beforeEach(() => {
  work = mkdtempSync(join(tmpdir(), 'cv-theme-pkg-'));
  userDir = join(work, 'user-themes');
});
afterEach(() => {
  rmSync(work, { recursive: true, force: true });
});

async function zipOf(files: Record<string, string>): Promise<string> {
  const zip = new JSZip();
  for (const [name, content] of Object.entries(files)) zip.file(name, content);
  const path = join(work, `t-${String(Math.random()).slice(2)}.zip`);
  writeFileSync(path, await zip.generateAsync({ type: 'nodebuffer' }));
  return path;
}

function minimalManifest(overrides: Record<string, unknown> = {}) {
  return JSON.stringify({ ...loadTheme('minimal-ats').manifest, id: 'my-theme', ...overrides });
}

describe('theme packages (ADR 0021)', () => {
  it('counts the entries before reading the archive (SA-20261223-33)', async () => {
    const load = vi.spyOn(JSZip, 'loadAsync');
    const many = await zipOf(Object.fromEntries(Array.from({ length: 700 }, (_, i) => [`e${i}`, ''])));
    load.mockClear();
    expect(await importThemePackage(many, userDir, [])).toMatchObject({ status: 'error', reason: 'invalid' });
    expect(load).not.toHaveBeenCalled();
    load.mockRestore();
  });

  it('exports a theme and imports it back; a taken id gets a new one and the name a suffix', async () => {
    const target = join(work, 'navy.zip');
    await exportThemePackage(loadTheme('navy-executive'), target);
    const entries = Object.keys((await JSZip.loadAsync(readFileSync(target))).files).sort();
    expect(entries).toEqual([THEME_MARKER, 'manifest.json', 'theme.css'].sort());

    const result = await importThemePackage(target, userDir, ['navy-executive', 'minimal-ats']);
    expect(result).toMatchObject({
      status: 'imported',
      id: 'navy-executive-2',
      renamedFrom: 'navy-executive',
    });
    if (result.status !== 'imported') return;
    expect(result.name.en).toMatch(/ \(2\)$/);

    // The registry loads it next to the built-in one, without errors.
    const { themes, errors } = await loadThemes(BUILTIN, userDir);
    expect(errors).toEqual([]);
    const imported = themes.find((t) => t.manifest.id === 'navy-executive-2');
    expect(imported?.source).toBe('user');
    expect(imported?.css).toBe(loadTheme('navy-executive').css);
  });

  it('keeps the id when it is free, and never overwrites a user theme', async () => {
    const path = await zipOf({ 'manifest.json': minimalManifest(), 'theme.css': 'body{}' });
    expect(await importThemePackage(path, userDir, [])).toMatchObject({ id: 'my-theme', renamedFrom: null });
    expect(await importThemePackage(path, userDir, ['my-theme'])).toMatchObject({ id: 'my-theme-2' });
    expect(readFileSync(join(userDir, 'my-theme', 'theme.css'), 'utf8')).toBe('body{}');
  });

  it('imports a theme folder through its manifest.json', async () => {
    const folder = join(work, 'folder-theme');
    mkdirSync(folder);
    writeFileSync(join(folder, 'manifest.json'), minimalManifest({ id: 'from-folder' }));
    writeFileSync(join(folder, 'theme.css'), '.cv{}');
    const result = await importThemePackage(join(folder, 'manifest.json'), userDir, []);
    expect(result).toMatchObject({ status: 'imported', id: 'from-folder' });
  });

  it('ignores a README or LICENSE that travels with the theme', async () => {
    const path = await zipOf({
      'manifest.json': minimalManifest(),
      'theme.css': '',
      'README.md': '# hi',
      LICENSE: 'MIT',
    });
    expect(await importThemePackage(path, userDir, [])).toMatchObject({ status: 'imported' });
  });

  it.each([
    [
      'an unexpected file',
      { 'manifest.json': minimalManifest(), 'theme.css': '', 'run.exe': 'x' },
      'invalid',
    ],
    [
      'a file inside a folder',
      { 'manifest.json': minimalManifest(), 'theme.css': '', 'x/README.md': '' },
      'invalid',
    ],
    ['a path that climbs out', { '../manifest.json': minimalManifest(), 'theme.css': '' }, 'invalid'],
    ['no stylesheet', { 'manifest.json': minimalManifest() }, 'invalid'],
    ['an invalid manifest', { 'manifest.json': '{"id":"x"}', 'theme.css': '' }, 'invalid'],
    [
      'a font the app does not have',
      { 'manifest.json': minimalManifest({ font: 'Comic Sans' }), 'theme.css': '' },
      'fontUnavailable',
    ],
    ['a broken manifest', { 'manifest.json': '{', 'theme.css': '' }, 'corrupt'],
    ['a project zip', { 'cv-builder-project.json': '{}', 'cv.json': '{}' }, 'notTheme'],
    [
      'a stylesheet with @import',
      { 'manifest.json': minimalManifest(), 'theme.css': '@import "https://x.example/a.css";' },
      'remoteContent',
    ],
    [
      'a stylesheet with a remote url()',
      { 'manifest.json': minimalManifest(), 'theme.css': '.cv{background:url( "https://x.example/p.png")}' },
      'remoteContent',
    ],
    [
      'a stylesheet with a relative url()',
      { 'manifest.json': minimalManifest(), 'theme.css': '.cv{background:url(p.png)}' },
      'remoteContent',
    ],
  ] as const)('refuses %s', async (_label, files, reason) => {
    const path = await zipOf(files);
    expect(await importThemePackage(path, userDir, [])).toMatchObject({ status: 'error', reason });
  });

  it('refuses a stylesheet that is too large once unpacked, whatever the zip declares', async () => {
    const path = await zipOf({ 'manifest.json': minimalManifest(), 'theme.css': 'a'.repeat(300 * 1024) });
    expect(await importThemePackage(path, userDir, [])).toMatchObject({
      status: 'error',
      reason: 'tooLarge',
    });
  });

  it('explains what to pick when another JSON file is chosen', async () => {
    const path = join(work, 'cv.json');
    writeFileSync(path, '{}');
    expect(await importThemePackage(path, userDir, [])).toMatchObject({
      status: 'error',
      reason: 'notTheme',
    });
  });

  it('accepts data: and #fragment urls in a stylesheet', async () => {
    const css = ".a{background:url(data:image/png;base64,AAAA)} .b{fill:url(#cv-half)} .c{x:url( 'data:x')}";
    const path = await zipOf({ 'manifest.json': minimalManifest(), 'theme.css': css });
    expect(await importThemePackage(path, userDir, [])).toMatchObject({ status: 'imported' });
  });

  it('never writes into an existing folder, even one named differently from its theme id', async () => {
    // A user theme with id "mine" lives in a folder called "shared" (copied in by hand).
    mkdirSync(join(userDir, 'shared'), { recursive: true });
    writeFileSync(join(userDir, 'shared', 'manifest.json'), minimalManifest({ id: 'mine' }));
    writeFileSync(join(userDir, 'shared', 'theme.css'), '/* mine */');
    const path = await zipOf({
      'manifest.json': minimalManifest({ id: 'shared' }),
      'theme.css': '/* other */',
    });
    const result = await importThemePackage(path, userDir, ['mine']);
    expect(result).toMatchObject({ status: 'imported', id: 'shared-2', renamedFrom: 'shared' });
    expect(readFileSync(join(userDir, 'shared', 'theme.css'), 'utf8')).toBe('/* mine */');
    // Nothing left of the staging folder.
    expect(readdirSync(userDir).sort()).toEqual(['shared', 'shared-2']);
  });

  it('numbers copies from the original id, also for long ids', async () => {
    const long = `t${'a'.repeat(69)}`;
    const path = await zipOf({ 'manifest.json': minimalManifest({ id: long }), 'theme.css': '' });
    expect(await importThemePackage(path, userDir, [long])).toMatchObject({ id: `${long}-2` });
    const third = await importThemePackage(path, userDir, [long]);
    expect(third).toMatchObject({ id: `${long}-3` });
    if (third.status === 'imported') expect(third.name.en).toMatch(/ \(3\)$/);
  });

  it('refuses something that is not a zip', async () => {
    const path = join(work, 'not.zip');
    writeFileSync(path, 'hello');
    expect(await importThemePackage(path, userDir, [])).toMatchObject({ status: 'error', reason: 'corrupt' });
  });

  describe("with one of the user's fonts (ADR 0022)", () => {
    const ATKINSON = resolve(__dirname, '../../fixtures/fonts/atkinson-hyperlegible');
    const fontFiles = ['Regular', 'Bold'].map((style) => ({
      name: `AtkinsonHyperlegible-${style}.ttf`,
      bytes: new Uint8Array(readFileSync(join(ATKINSON, `AtkinsonHyperlegible-${style}.ttf`))),
    }));
    afterEach(() => {
      registerUserFonts([]);
    });

    it('carries the font, and installs it on a computer that does not have it', async () => {
      const fontsHere = join(work, 'fonts-here');
      await addFontFamily(fontsHere, fontFiles, []);
      registerUserFonts((await loadUserFonts(fontsHere)).fonts);
      const base = loadTheme('minimal-ats');
      const theme = {
        ...base,
        manifest: { ...base.manifest, id: 'readable', font: 'Atkinson Hyperlegible' },
      };
      const target = join(work, 'readable.zip');
      await exportThemePackage(theme, target, fontsHere);
      const entries = Object.keys((await JSZip.loadAsync(readFileSync(target))).files).sort();
      expect(entries).toEqual(expect.arrayContaining(['fonts/Regular.ttf', 'fonts/Bold.ttf']));

      // Elsewhere: no such font yet.
      registerUserFonts([]);
      const fontsThere = join(work, 'fonts-there');
      const result = await importThemePackage(target, userDir, [], { dir: fontsThere, existing: [] });
      expect(result).toMatchObject({
        status: 'imported',
        id: 'readable',
        fontAdded: 'Atkinson Hyperlegible',
      });
      expect((await loadUserFonts(fontsThere)).fonts.map((f) => f.family)).toEqual(['Atkinson Hyperlegible']);
    });

    it('refuses a theme whose included font is not the one it names, and adds nothing', async () => {
      const path = await zipOf({
        'manifest.json': minimalManifest({ font: 'Someone Else' }),
        'theme.css': '',
      });
      const zip = await JSZip.loadAsync(readFileSync(path));
      zip.file('fonts/Regular.ttf', fontFiles[0]?.bytes ?? new Uint8Array());
      writeFileSync(path, await zip.generateAsync({ type: 'nodebuffer' }));
      const fonts = join(work, 'f-mismatch');
      expect(await importThemePackage(path, userDir, [], { dir: fonts, existing: [] })).toMatchObject({
        status: 'error',
        reason: 'fontUnavailable',
        font: 'Someone Else',
      });
      // Refused before anything was written: not even the fonts folder exists.
      expect(existsSync(fonts) ? readdirSync(fonts) : []).toEqual([]);
    });

    it('refuses a manifest whose font name could break out of CSS', async () => {
      const path = await zipOf({
        'manifest.json': minimalManifest({ font: 'x"}</style>' }),
        'theme.css': '',
      });
      expect(await importThemePackage(path, userDir, [])).toMatchObject({
        status: 'error',
        reason: 'invalid',
      });
    });

    it('refuses a theme whose font is neither available nor included', async () => {
      const path = await zipOf({
        'manifest.json': minimalManifest({ font: 'Atkinson Hyperlegible' }),
        'theme.css': '',
      });
      expect(
        await importThemePackage(path, userDir, [], { dir: join(work, 'f'), existing: [] }),
      ).toMatchObject({
        status: 'error',
        reason: 'fontUnavailable',
      });
    });
  });
});
