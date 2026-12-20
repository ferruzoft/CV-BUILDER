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
import type { RatingIcon } from '@core/rating/icon';
import {
  addIcon,
  adoptIcon,
  loadUserIcons,
  removeIconFile,
  updateIcon,
} from '../../src/main/icons/icon-library';
import { ProjectStore } from '../../src/main/storage/project-store';
import { exportProjectZip, importProjectZip } from '../../src/main/storage/project-zip';
import { exportThemePackage, importThemePackage } from '../../src/main/themes/theme-package';
import { loadTheme } from './core/helpers';

const TOOTH = readFileSync(resolve(__dirname, '../../fixtures/icons/tooth.svg'), 'utf8');
const OUTLINE = readFileSync(resolve(__dirname, '../../fixtures/icons/outline-star.svg'), 'utf8');
const FIXTURE = resolve(__dirname, '../../fixtures/cv-fixture.json');

let work: string;
let iconsDir: string;

beforeEach(() => {
  work = mkdtempSync(join(tmpdir(), 'cv-icons-'));
  iconsDir = join(work, 'icons');
});
afterEach(() => {
  rmSync(work, { recursive: true, force: true });
});

async function added(
  name = 'Tooth',
  units: Record<string, string> = { es: 'muelas', en: ' teeth ', pt: '' },
) {
  const result = await addIcon(iconsDir, TOOTH, { name, units });
  if (result.status !== 'added') throw new Error(result.message);
  return result.icon;
}

describe('the rating icon library (ADR 0024)', () => {
  it('adds an icon from an SVG under a new id, with trimmed unit names, and loads it back', async () => {
    const icon = await added();
    expect(icon).toMatchObject({
      id: 'tooth',
      name: 'Tooth',
      units: { es: 'muelas', en: 'teeth' },
      width: 24,
    });
    expect(readdirSync(iconsDir)).toEqual(['tooth.json']);
    const again = await added();
    expect(again.id).toBe('tooth-2'); // never over another icon
    const { icons, errors } = await loadUserIcons(iconsDir);
    expect(icons.map((i) => i.id)).toEqual(['tooth', 'tooth-2']);
    expect(errors).toEqual([]);
  });

  it('refuses SVGs that cannot be an icon, writing nothing', async () => {
    expect(await addIcon(iconsDir, OUTLINE, { name: 'Star', units: {} })).toMatchObject({
      status: 'error',
      reason: 'strokesOnly',
    });
    expect(await addIcon(iconsDir, '<html/>', { name: 'X', units: {} })).toMatchObject({ reason: 'notSvg' });
    expect(await addIcon(iconsDir, TOOTH, { name: '  ', units: {} })).toMatchObject({ reason: 'invalid' });
    expect(existsSync(iconsDir)).toBe(false);
  });

  it('reports broken or tampered files instead of loading them', async () => {
    const icon = await added();
    mkdirSync(iconsDir, { recursive: true });
    writeFileSync(join(iconsDir, 'broken.json'), '{');
    writeFileSync(join(iconsDir, 'renamed.json'), JSON.stringify(icon));
    writeFileSync(
      join(iconsDir, 'evil.json'),
      JSON.stringify({
        ...icon,
        id: 'evil',
        shapes: [{ d: 'M0 0"/><script>alert(1)</script>', evenOdd: false }],
      }),
    );
    writeFileSync(join(iconsDir, 'notes.txt'), 'ignored');
    const { icons, errors } = await loadUserIcons(iconsDir);
    expect(icons.map((i) => i.id)).toEqual(['tooth']);
    expect(errors.map((e) => e.file).sort()).toEqual(['broken.json', 'evil.json', 'renamed.json']);
    expect((await loadUserIcons(join(work, 'none'))).icons).toEqual([]);
  });

  it('renames an icon and changes its unit names; its shapes and id stay', async () => {
    const icon = await added();
    const result = await updateIcon(iconsDir, [icon], 'tooth', { name: 'Molar', units: { pt: 'dentes' } });
    expect(result).toMatchObject({
      status: 'saved',
      icon: { id: 'tooth', name: 'Molar', units: { pt: 'dentes' } },
    });
    expect((await loadUserIcons(iconsDir)).icons[0]?.shapes).toEqual(icon.shapes);
    // Unit names in other languages (from a zip) stay; one sent empty is removed.
    const withFr = { ...icon, units: { ...icon.units, fr: 'dents' } };
    expect(
      await updateIcon(iconsDir, [withFr], 'tooth', { name: 'Molar', units: { es: '', en: 'molars' } }),
    ).toMatchObject({ status: 'saved' });
    expect((await loadUserIcons(iconsDir)).icons[0]?.units).toEqual({ fr: 'dents', en: 'molars' });
    expect(await updateIcon(iconsDir, [icon], 'other', { name: 'X', units: {} })).toEqual({
      status: 'notFound',
    });
    expect(await updateIcon(iconsDir, [icon], 'tooth', { name: '', units: {} })).toMatchObject({
      status: 'error',
    });
  });

  it('adopts a carried icon only when its id is free, and validates it', async () => {
    const icon = await added();
    const other: RatingIcon = { ...icon, name: 'Other', shapes: [{ d: 'M0 0L24 0L24 24Z', evenOdd: false }] };
    expect(await adoptIcon(iconsDir, [icon], other)).toEqual({ id: 'tooth', added: false });
    expect((await loadUserIcons(iconsDir)).icons[0]?.name).toBe('Tooth'); // kept, never replaced
    expect(await adoptIcon(iconsDir, [], { ...other, id: 'other' })).toEqual({ id: 'other', added: true });
    expect(await adoptIcon(iconsDir, [], { ...other, id: 'other' })).toEqual({ id: 'other', added: false });
    expect(await adoptIcon(iconsDir, [], { ...other, id: 'bad', width: 999 })).toBeNull();
    await removeIconFile(iconsDir, 'other');
    await removeIconFile(iconsDir, '../tooth');
    expect(readdirSync(iconsDir).sort()).toEqual(['tooth.json']);
  });
});

describe('icons travelling in zips', () => {
  it('a theme zip carries its default icon, and importing it adds the icon when missing', async () => {
    const icon = await added();
    const theme = loadTheme('navy-executive');
    const withIcon = {
      ...theme,
      manifest: { ...theme.manifest, id: 'dental', ratingStyle: 'icon' as const, ratingIcon: 'tooth' },
    };
    const target = join(work, 'dental.zip');
    await exportThemePackage(withIcon, target, undefined, [icon]);
    expect(Object.keys((await JSZip.loadAsync(readFileSync(target))).files)).toContain('icon.json');

    const otherIcons = join(work, 'other-icons');
    const result = await importThemePackage(target, join(work, 'themes'), [], undefined, {
      dir: otherIcons,
      existing: [],
    });
    expect(result).toMatchObject({ status: 'imported', id: 'dental', iconAdded: 'tooth' });
    expect((await loadUserIcons(otherIcons)).icons.map((i) => i.id)).toEqual(['tooth']);
    // Imported again (as a copy): the icon is already there and is kept.
    const again = await importThemePackage(target, join(work, 'themes'), ['dental'], undefined, {
      dir: otherIcons,
      existing: (await loadUserIcons(otherIcons)).icons,
    });
    expect(again).toMatchObject({ status: 'imported', iconAdded: null });
  });

  it('a theme zip’s icon must be the one its manifest names; a failed install removes it again', async () => {
    const icon = await added();
    const theme = loadTheme('navy-executive');
    const manifest = { ...theme.manifest, id: 'dental', ratingStyle: 'icon', ratingIcon: 'molar' };
    const zip = new JSZip();
    zip.file('manifest.json', JSON.stringify(manifest));
    zip.file(theme.manifest.stylesheet, theme.css);
    zip.file('icon.json', JSON.stringify(icon)); // id "tooth", not "molar"
    const path = join(work, 'mismatch.zip');
    writeFileSync(path, await zip.generateAsync({ type: 'nodebuffer' }));
    const otherIcons = join(work, 'other-icons');
    const result = await importThemePackage(path, join(work, 'themes'), [], undefined, {
      dir: otherIcons,
      existing: [],
    });
    expect(result).toMatchObject({ status: 'imported', iconAdded: null });
    expect(existsSync(otherIcons)).toBe(false);

    // A user themes path that is a file: the install fails, and the icon it brought is removed.
    zip.file('manifest.json', JSON.stringify({ ...manifest, ratingIcon: 'tooth' }));
    writeFileSync(path, await zip.generateAsync({ type: 'nodebuffer' }));
    writeFileSync(join(work, 'not-a-folder'), '');
    const failed = await importThemePackage(path, join(work, 'not-a-folder'), [], undefined, {
      dir: otherIcons,
      existing: [],
    });
    expect(failed).toMatchObject({ status: 'error' });
    expect(readdirSync(otherIcons)).toEqual([]);
  });

  it('a project zip carries every icon, and importing adds the missing ones', async () => {
    await added();
    await added('Paw', {});
    const store = new ProjectStore(join(work, 'data'));
    if ((await store.importFile(FIXTURE)).status !== 'imported') throw new Error('fixture import failed');
    const zipPath = join(work, 'project.zip');
    await exportProjectZip(store, join(work, 'themes'), zipPath, new Date(), undefined, iconsDir);
    const names = Object.keys((await JSZip.loadAsync(readFileSync(zipPath))).files);
    expect(names).toEqual(expect.arrayContaining(['icons/tooth.json', 'icons/paw.json']));

    const other = new ProjectStore(join(work, 'other'));
    const otherIcons = join(work, 'other-icons');
    const result = await importProjectZip(other, join(work, 'other-themes'), zipPath, undefined, otherIcons);
    expect(result).toMatchObject({ status: 'imported' });
    if (result.status !== 'imported') return;
    expect(result.iconsImported.sort()).toEqual(['paw', 'tooth']);
    const again = await importProjectZip(other, join(work, 'other-themes'), zipPath, undefined, otherIcons);
    expect(again).toMatchObject({ status: 'imported', iconsImported: [] });
  });

  it('a project zip with a damaged icon still imports, and refuses unexpected icon paths', async () => {
    const store = new ProjectStore(join(work, 'data'));
    if ((await store.importFile(FIXTURE)).status !== 'imported') throw new Error('fixture import failed');
    const zipPath = join(work, 'project.zip');
    await exportProjectZip(store, join(work, 'themes'), zipPath);
    const zip = await JSZip.loadAsync(readFileSync(zipPath));
    zip.file('icons/broken.json', '{');
    writeFileSync(zipPath, await zip.generateAsync({ type: 'nodebuffer' }));
    const other = new ProjectStore(join(work, 'other'));
    const result = await importProjectZip(other, join(work, 'other-themes'), zipPath, undefined, iconsDir);
    expect(result).toMatchObject({ status: 'imported', iconsImported: [] });

    zip.file('icons/sub/x.json', '{}');
    writeFileSync(zipPath, await zip.generateAsync({ type: 'nodebuffer' }));
    expect(await importProjectZip(other, join(work, 'other-themes'), zipPath)).toMatchObject({
      status: 'error',
      reason: 'invalid',
    });
  });
});
