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
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setProfileField } from '@core/model/operations';
import { AUTO_BACKUPS_KEPT, MAX_IMPORT_BYTES, ProjectStore } from '../../src/main/storage/project-store';
import { addFontFamily } from '../../src/main/fonts/font-library';
import { exportProjectZip, importProjectZip, ZIP_MARKER } from '../../src/main/storage/project-zip';
import { loadTheme } from './core/helpers';

const FIXTURE = resolve(__dirname, '../../fixtures/cv-fixture.json');

let dir: string;
let store: ProjectStore;
let themesDir: string;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'cvb-backups-'));
  store = new ProjectStore(join(dir, 'data'));
  themesDir = join(dir, 'themes');
  // Twice: the second import backs up the first, so every test starts with one "before-import" copy.
  for (let i = 0; i < 2; i++) {
    const result = await store.importFile(FIXTURE);
    if (result.status !== 'imported') throw new Error('fixture import failed');
  }
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function writeUserTheme(id: string): void {
  const theme = loadTheme('minimal-ats');
  mkdirSync(join(themesDir, id), { recursive: true });
  writeFileSync(join(themesDir, id, 'manifest.json'), JSON.stringify({ ...theme.manifest, id }));
  writeFileSync(join(themesDir, id, theme.manifest.stylesheet), theme.css);
}

describe('backups', () => {
  it('takes one automatic copy per day and keeps only the newest ones', async () => {
    const day = 24 * 60 * 60 * 1000;
    const start = Date.parse('2026-01-01T09:00:00Z');
    expect(await store.autoBackup(new Date(start))).toMatch(/^cv-auto-/);
    expect(await store.autoBackup(new Date(start + day / 2))).toBeNull(); // same day
    for (let i = 1; i <= AUTO_BACKUPS_KEPT + 3; i++) await store.autoBackup(new Date(start + i * day));
    const autos = (await store.listBackups()).filter((b) => b.reason === 'auto');
    expect(autos).toHaveLength(AUTO_BACKUPS_KEPT);
    expect(autos[0]?.createdAt).toBe(new Date(start + (AUTO_BACKUPS_KEPT + 3) * day).toISOString());
    // Other backups are never pruned.
    expect((await store.listBackups()).some((b) => b.reason === 'before-import')).toBe(true);
  });

  it('lists only backups this app wrote, newest first, with their reason', async () => {
    await store.backupCurrent('manual', 'copy', new Date('2099-03-01T10:00:00Z'));
    writeFileSync(join(store.backupDir, 'notes.txt'), 'not a backup');
    const list = await store.listBackups();
    expect(list.map((b) => b.reason)).toEqual(['manual', 'before-import']);
    expect(list[0]).toMatchObject({
      name: 'cv-manual-2099-03-01T10-00-00-000Z.json',
      createdAt: '2099-03-01T10:00:00.000Z',
    });
    expect(list[0]?.size).toBeGreaterThan(1000);
  });

  it('restores a backup, keeping a copy of the project it replaces', async () => {
    const original = (await store.load()).status === 'ready' ? readFileSync(store.cvPath, 'utf8') : '';
    const name = await store.backupCurrent('manual');
    const loaded = await store.load();
    if (loaded.status !== 'ready') throw new Error('load failed');
    await store.save(setProfileField(loaded.document, 'name', 'Someone Else'));

    const restored = await store.restoreBackup(name ?? '');
    expect(restored.status).toBe('imported');
    expect(readFileSync(store.cvPath, 'utf8')).toBe(original);
    const before = (await store.listBackups()).find((b) => b.reason === 'before-restore');
    expect(readFileSync(join(store.backupDir, before?.name ?? ''), 'utf8')).toContain('Someone Else');
  });

  it('restores one whose file is larger than an imported one may be, when its project is not', async () => {
    const [name = ''] = readdirSync(join(dir, 'data', 'backups'));
    const file = join(dir, 'data', 'backups', name);
    writeFileSync(file, readFileSync(file, 'utf8') + ' '.repeat(MAX_IMPORT_BYTES));
    expect(await store.importFile(file)).toMatchObject({ status: 'error', reason: 'tooLarge' });
    expect(await store.restoreBackup(name)).toMatchObject({ status: 'imported' });
  });

  it('refuses anything that is not a backup name', async () => {
    for (const name of [
      '../data/cv.json',
      'cv.json',
      join(store.backupDir, 'x.json'),
      'cv-auto-..%2f.json',
    ]) {
      expect(await store.restoreBackup(name)).toMatchObject({ status: 'error', reason: 'invalid' });
    }
  });
});

describe('project zip', () => {
  it('round-trips the project and the user themes', async () => {
    writeUserTheme('my-theme');
    const zipPath = join(dir, 'project.zip');
    const { themes } = await exportProjectZip(store, themesDir, zipPath);
    expect(themes).toEqual(['my-theme']);
    const zip = await JSZip.loadAsync(readFileSync(zipPath));
    expect(Object.keys(zip.files).sort()).toEqual(
      [
        ZIP_MARKER,
        'cv.json',
        'themes/',
        'themes/my-theme/',
        'themes/my-theme/manifest.json',
        'themes/my-theme/theme.css',
      ].sort(),
    );

    // Into a fresh profile.
    const other = new ProjectStore(join(dir, 'other'));
    const otherThemes = join(dir, 'other-themes');
    const result = await importProjectZip(other, otherThemes, zipPath);
    expect(result).toMatchObject({ status: 'imported', themesImported: ['my-theme'], themesSkipped: [] });
    expect(readFileSync(other.cvPath, 'utf8')).toBe(readFileSync(store.cvPath, 'utf8'));
    expect(existsSync(join(otherThemes, 'my-theme', 'theme.css'))).toBe(true);

    // Importing again never overwrites an existing user theme; the current project is backed up.
    const again = await importProjectZip(other, otherThemes, zipPath);
    expect(again).toMatchObject({ status: 'imported', themesImported: [], themesSkipped: ['my-theme'] });
    expect((await other.listBackups()).some((b) => b.reason === 'before-import-zip')).toBe(true);
  });

  it('carries the user fonts its themes use, and adds them where they are missing', async () => {
    const ATKINSON = resolve(__dirname, '../../fixtures/fonts/atkinson-hyperlegible');
    const fontsDir = join(dir, 'fonts');
    await addFontFamily(
      fontsDir,
      [
        {
          name: 'r.ttf',
          bytes: new Uint8Array(readFileSync(join(ATKINSON, 'AtkinsonHyperlegible-Regular.ttf'))),
        },
      ],
      [],
    );
    const theme = loadTheme('minimal-ats');
    mkdirSync(join(themesDir, 'readable'), { recursive: true });
    writeFileSync(
      join(themesDir, 'readable', 'manifest.json'),
      JSON.stringify({ ...theme.manifest, id: 'readable', font: 'Atkinson Hyperlegible' }),
    );
    writeFileSync(join(themesDir, 'readable', theme.manifest.stylesheet), theme.css);
    const zipPath = join(dir, 'with-font.zip');
    await exportProjectZip(store, themesDir, zipPath, new Date(), fontsDir);
    const zip = await JSZip.loadAsync(readFileSync(zipPath));
    expect(Object.keys(zip.files)).toContain('fonts/atkinson-hyperlegible/Regular.ttf');

    const other = new ProjectStore(join(dir, 'other2'));
    const otherFonts = join(dir, 'other-fonts');
    const result = await importProjectZip(other, join(dir, 'other-themes2'), zipPath, otherFonts);
    expect(result).toMatchObject({
      status: 'imported',
      themesImported: ['readable'],
      fontsImported: ['Atkinson Hyperlegible'],
    });
    // Again: the font is already there, so nothing is added (and nothing replaced).
    const again = await importProjectZip(other, join(dir, 'other-themes2'), zipPath, otherFonts);
    expect(again).toMatchObject({ status: 'imported', fontsImported: [] });
  });

  async function craft(files: Record<string, string>): Promise<string> {
    const zip = new JSZip();
    for (const [name, content] of Object.entries(files)) zip.file(name, content);
    const path = join(dir, `crafted-${String(Math.random()).slice(2)}.zip`);
    writeFileSync(path, await zip.generateAsync({ type: 'uint8array' }));
    return path;
  }

  it('rejects archives that are not ours or try to write elsewhere, leaving the project untouched', async () => {
    const cv = readFileSync(store.cvPath, 'utf8');
    const marker = JSON.stringify({ format: 'cv-builder-project', version: 1 });
    const cases: [Record<string, string>, string][] = [
      [{ 'cv.json': cv }, 'invalid'], // no marker
      [{ [ZIP_MARKER]: marker, 'cv.json': cv, '../evil.txt': 'x' }, 'invalid'],
      [{ [ZIP_MARKER]: marker, 'cv.json': cv, 'themes/x/../../evil.css': 'x' }, 'invalid'],
      [{ [ZIP_MARKER]: marker, 'cv.json': cv, 'run.exe': 'x' }, 'invalid'],
      [{ [ZIP_MARKER]: marker, 'cv.json': '{"schemaVersion": 3}' }, 'invalid'],
      [{ [ZIP_MARKER]: marker, 'cv.json': 'not json' }, 'corrupt'],
    ];
    for (const [files, reason] of cases) {
      expect(
        await importProjectZip(store, themesDir, await craft(files)),
        Object.keys(files).join(','),
      ).toMatchObject({
        status: 'error',
        reason,
      });
    }
    writeFileSync(join(dir, 'plain.zip'), 'not a zip');
    expect(await importProjectZip(store, themesDir, join(dir, 'plain.zip'))).toMatchObject({
      status: 'error',
      reason: 'corrupt',
    });
    expect(readFileSync(store.cvPath, 'utf8')).toBe(cv);
    expect(existsSync(themesDir) ? readdirSync(themesDir) : []).toEqual([]);
    expect(existsSync(join(dir, 'evil.txt'))).toBe(false);
  });

  it('stops unpacking an entry that is too large once unpacked (compression bomb)', async () => {
    const zip = new JSZip();
    zip.file(ZIP_MARKER, JSON.stringify({ format: 'cv-builder-project', version: 1 }));
    // About 6 MB of spaces: a few KB compressed, over the 5 MB limit of a project file.
    zip.file('cv.json', `{"schemaVersion": 3, "pad": "${' '.repeat(6 * 1024 * 1024)}"}`);
    const path = join(dir, 'bomb.zip');
    const bytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
    expect(bytes.byteLength).toBeLessThan(100_000);
    writeFileSync(path, bytes);
    const cv = readFileSync(store.cvPath, 'utf8');
    expect(await importProjectZip(store, themesDir, path)).toMatchObject({
      status: 'error',
      reason: 'tooLarge',
    });
    expect(readFileSync(store.cvPath, 'utf8')).toBe(cv);
  });

  it('skips a theme whose manifest is invalid or does not match its folder', async () => {
    const theme = loadTheme('minimal-ats');
    const marker = JSON.stringify({ format: 'cv-builder-project', version: 1 });
    const path = await craft({
      [ZIP_MARKER]: marker,
      'cv.json': readFileSync(store.cvPath, 'utf8'),
      'themes/good/manifest.json': JSON.stringify({ ...theme.manifest, id: 'good' }),
      'themes/good/theme.css': theme.css,
      'themes/liar/manifest.json': JSON.stringify({ ...theme.manifest, id: 'someone-else' }),
      'themes/liar/theme.css': theme.css,
      'themes/broken/manifest.json': '{',
    });
    expect(await importProjectZip(store, themesDir, path)).toMatchObject({
      status: 'imported',
      themesImported: ['good'],
      themesSkipped: expect.arrayContaining(['liar', 'broken']),
    });
  });
});
