/**
 * Sharing one theme (backlog item 6, ADR 0021): a zip with
 *
 *   cv-builder-theme.json   marker (format, version)
 *   manifest.json           the theme's manifest
 *   <stylesheet>.css        its stylesheet
 *   fonts/<Style>.ttf       the theme's font, when it is one of the user's own (ADR 0022)
 *   icon.json               the theme's default rating icon, when it has one (ADR 0024)
 *   README.md, LICENSE…     optional, ignored on import
 *
 * Import also accepts a theme FOLDER, chosen through its manifest.json. Either way the input is untrusted:
 * only those files, size limits counted while unpacking, the manifest validated (and its font bundled), and
 * an existing theme is never overwritten — a taken id gets a new one ("…-2") and the name a "(2)".
 * Pure Node (no Electron) so it is unit-tested with temp folders.
 */
import { lstat, mkdir, mkdtemp, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import JSZip from 'jszip';
import { z } from 'zod';
import { readFontFile } from '@core/themes/font-file';
import { findFont, sameFamily, type FontFamily } from '@core/themes/fonts';
import { addFontFamily, MAX_FONT_FILE_BYTES } from '../fonts/font-library';
import { adoptIcon, MAX_ICON_FILE_BYTES, removeIconFile } from '../icons/icon-library';
import type { RatingIcon } from '@core/rating/icon';
import { themeManifestSchema, type Theme, type ThemeManifest } from '@core/themes/manifest';
import { firstStylesheetProblem, upgradeLegacyStylesheet } from '@core/themes/stylesheet-policy';
import { atomicWriteFile, toPrettyJson } from '../storage/atomic-write';
import { zipEntryCount } from '../storage/zip-entries';
import { MAX_STYLESHEET_BYTES } from './theme-registry';
import { describeError } from '../error-text';

export const THEME_MARKER = 'cv-builder-theme.json';
const MAX_ZIP_BYTES = 45 * 1024 * 1024; // up to four font files of 10 MB
const MAX_FONTS = 4;
const FONT_ENTRY = /^fonts\/[\w.-]+\.ttf$/i;
const MAX_MANIFEST_BYTES = 64 * 1024;
const MAX_ENTRIES = 11;
const ICON_ENTRY = 'icon.json';
/** Files a theme author may add for people (not copied into the app). */
const IGNORED = /^(readme(\.md|\.txt)?|licen[cs]e(\.md|\.txt)?)$/i;

export const THEME_IMPORT_ERRORS = [
  'tooLarge',
  'corrupt',
  'invalid',
  'notTheme',
  'remoteContent',
  'hiddenText',
  'fontUnavailable',
  'io',
] as const;

export interface ThemeImportError {
  status: 'error';
  reason: (typeof THEME_IMPORT_ERRORS)[number];
  message: string;
  /** For `fontUnavailable`: the font the theme names. */
  font?: string;
}

export type ThemeImportResult =
  | {
      status: 'imported';
      id: string;
      name: ThemeManifest['name'];
      renamedFrom: string | null;
      /** The theme brought its font, which was added to the user's fonts. */
      fontAdded: string | null;
      /** The theme brought its rating icon, which was added to the user's icons (its id). */
      iconAdded: string | null;
    }
  | ThemeImportError;

interface ThemeFiles {
  manifest: ThemeManifest;
  css: string;
  fonts: { name: string; bytes: Uint8Array }[];
  /** Parsed icon.json (validated when it is adopted). */
  icon?: unknown;
}

/** Where the user's rating icons live and which exist, to add the icon a theme brings with it. */
export interface UserIconsTarget {
  dir: string;
  existing: readonly RatingIcon[];
}

/** Where the user's fonts live and which are installed, to add a font a theme brings with it. */
export interface UserFontsTarget {
  dir: string;
  existing: readonly FontFamily[];
}

class TooLarge extends Error {}

/** Longest id the manifest schema accepts. */
const MAX_ID = 80;

const error = (reason: ThemeImportError['reason'], message: string): ThemeImportError => ({
  status: 'error',
  reason,
  message,
});

/** Writes `theme` as a shareable zip at `target`. Built-in themes can be shared too (as a starting point). */
export async function exportThemePackage(
  theme: Theme,
  target: string,
  userFontsDir?: string,
  icons: readonly RatingIcon[] = [],
): Promise<{ size: number }> {
  const zip = new JSZip();
  zip.file(THEME_MARKER, `${JSON.stringify({ format: 'cv-builder-theme', version: 1 }, null, 2)}\n`);
  zip.file('manifest.json', toPrettyJson(theme.manifest));
  zip.file(theme.manifest.stylesheet, theme.css);
  // A user font travels with the theme, so the theme works on another computer.
  const font = findFont(theme.manifest.font);
  if (font?.source === 'user' && userFontsDir !== undefined) {
    for (const file of Object.values(font.files)) {
      zip.file(`fonts/${basename(file)}`, await readFile(join(userFontsDir, file)));
    }
  }
  // So does its default rating icon.
  const icon = icons.find((i) => i.id === theme.manifest.ratingIcon);
  if (icon) zip.file(ICON_ENTRY, toPrettyJson(icon));
  const bytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  await atomicWriteFile(target, bytes);
  return { size: bytes.byteLength };
}

/** Parses and checks a manifest; the stylesheet name it gives must then exist next to it. */
function parseManifest(text: string): ThemeManifest | ThemeImportError {
  let json: unknown;
  try {
    json = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return error('corrupt', 'manifest.json is not valid JSON.');
  }
  const parsed = themeManifestSchema.safeParse(json);
  if (!parsed.success) return error('invalid', z.prettifyError(parsed.error));
  return parsed.data;
}

/** Unpacks one entry counting the bytes really produced (declared sizes in a zip can lie). */
function readEntry(file: JSZip.JSZipObject, maxBytes: number): Promise<string> {
  return readEntryBytes(file, maxBytes).then((b) => b.toString('utf8'));
}

function readEntryBytes(file: JSZip.JSZipObject, maxBytes: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let done = false;
    const stream = file.nodeStream('nodebuffer');
    stream.on('data', (chunk: Buffer) => {
      if (done) return;
      size += chunk.length;
      if (size > maxBytes) {
        done = true;
        stream.pause();
        stream.removeAllListeners('data');
        reject(new TooLarge(`${file.name} is too large.`));
        return;
      }
      chunks.push(chunk);
    });
    stream.on('error', (e: Error) => {
      if (!done) reject(e);
      done = true;
    });
    stream.on('end', () => {
      if (!done) resolve(Buffer.concat(chunks));
      done = true;
    });
  });
}

async function readZip(path: string): Promise<ThemeFiles | ThemeImportError> {
  if ((await stat(path)).size > MAX_ZIP_BYTES) return error('tooLarge', 'The theme file is too large.');
  const bytes = await readFile(path);
  // Folders count as entries too, so this is only a first, generous limit (SA-20261223-33).
  if ((zipEntryCount(bytes) ?? 0) > MAX_ENTRIES * 3) return error('invalid', 'Too many files for a theme.');
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(bytes);
  } catch {
    return error('corrupt', 'Not a zip file.');
  }
  const files = Object.values(zip.files).filter((f) => !f.dir);
  if (files.length > MAX_ENTRIES) return error('invalid', 'Too many files for a theme.');
  // JSZip cleans names such as "../x" itself; a zip that needed it is refused all the same.
  if (files.some((f) => f.unsafeOriginalName !== undefined && f.unsafeOriginalName !== f.name)) {
    return error('invalid', 'The theme zip contains unsafe file paths.');
  }
  if (files.some((f) => (f.name.includes('/') && !FONT_ENTRY.test(f.name)) || f.name.includes('\\'))) {
    return error(
      'invalid',
      'A theme zip holds its files at the top level (fonts in fonts/), without other folders.',
    );
  }
  const fontEntries = files.filter((f) => FONT_ENTRY.test(f.name));
  if (fontEntries.length > MAX_FONTS) return error('invalid', 'Too many font files for a theme.');
  const manifestFile = zip.file('manifest.json');
  if (!manifestFile) {
    return zip.file('cv.json')
      ? error('notTheme', 'This is a project, not a theme.')
      : error('invalid', 'No manifest.json.');
  }
  try {
    const manifest = parseManifest(await readEntry(manifestFile, MAX_MANIFEST_BYTES));
    if ('status' in manifest) return manifest;
    const allowed = new Set([THEME_MARKER, 'manifest.json', manifest.stylesheet, ICON_ENTRY]);
    const unexpected = files.find(
      (f) => !allowed.has(f.name) && !IGNORED.test(f.name) && !FONT_ENTRY.test(f.name),
    );
    if (unexpected) return error('invalid', `Unexpected file in the theme: ${unexpected.name}`);
    const cssFile = zip.file(manifest.stylesheet);
    if (!cssFile) return error('invalid', `The stylesheet ${manifest.stylesheet} is missing.`);
    const css = await readEntry(cssFile, MAX_STYLESHEET_BYTES);
    const fonts: ThemeFiles['fonts'] = [];
    for (const f of fontEntries) {
      fonts.push({
        name: basename(f.name),
        bytes: new Uint8Array(await readEntryBytes(f, MAX_FONT_FILE_BYTES)),
      });
    }
    const iconFile = zip.file(ICON_ENTRY);
    const icon = iconFile ? parseIcon(await readEntry(iconFile, MAX_ICON_FILE_BYTES)) : undefined;
    return { manifest, css, fonts, ...(icon !== undefined ? { icon } : {}) };
  } catch (e) {
    if (e instanceof TooLarge) return error('tooLarge', e.message);
    return error('corrupt', describeError(e));
  }
}

/** icon.json's content, or undefined when it is not JSON (the theme then draws stars). */
function parseIcon(text: string): unknown {
  try {
    return JSON.parse(text.replace(/^\uFEFF/, '')) as unknown;
  } catch {
    return undefined;
  }
}

async function readSmallFile(path: string, maxBytes: number): Promise<string> {
  return (await readSmallBytes(path, maxBytes)).toString('utf8');
}

async function readSmallBytes(path: string, maxBytes: number): Promise<Buffer> {
  // A link could point anywhere on the computer: a theme folder holds real files only.
  if ((await lstat(path)).isSymbolicLink()) throw new Error(`${basename(path)} is a link, not a file.`);
  if ((await stat(path)).size > maxBytes) throw new TooLarge(`${basename(path)} is too large.`);
  return readFile(path);
}

/** A theme folder's `fonts/*.ttf`, if it has that folder. */
async function readFolderFonts(folder: string): Promise<ThemeFiles['fonts']> {
  const names = await readdir(join(folder, 'fonts')).catch(() => [] as string[]);
  const ttf = names.filter((n) => /\.ttf$/i.test(n));
  if (ttf.length > MAX_FONTS) throw new Error('Too many font files for a theme.');
  const fonts: ThemeFiles['fonts'] = [];
  for (const name of ttf) {
    fonts.push({
      name,
      bytes: new Uint8Array(await readSmallBytes(join(folder, 'fonts', name), MAX_FONT_FILE_BYTES)),
    });
  }
  return fonts;
}

async function readFolder(manifestPath: string): Promise<ThemeFiles | ThemeImportError> {
  try {
    const manifest = parseManifest(await readSmallFile(manifestPath, MAX_MANIFEST_BYTES));
    if ('status' in manifest) return manifest;
    const css = await readSmallFile(
      join(dirname(manifestPath), manifest.stylesheet),
      MAX_STYLESHEET_BYTES,
    ).catch((e: unknown) => {
      if (e instanceof TooLarge) throw e;
      return null;
    });
    if (css === null) return error('invalid', `The stylesheet ${manifest.stylesheet} is missing.`);
    const iconText = await readSmallFile(join(dirname(manifestPath), ICON_ENTRY), MAX_ICON_FILE_BYTES).catch(
      (e: unknown) => {
        if (e instanceof TooLarge) throw e;
        return null;
      },
    );
    const icon = iconText === null ? undefined : parseIcon(iconText);
    return {
      manifest,
      css,
      fonts: await readFolderFonts(dirname(manifestPath)),
      ...(icon !== undefined ? { icon } : {}),
    };
  } catch (e) {
    if (e instanceof TooLarge) return error('tooLarge', e.message);
    return error('io', describeError(e));
  }
}

/**
 * Reads a theme from `path` — a theme zip, or the manifest.json of a theme folder — and installs it as a
 * user theme in `userDir`. `takenIds` are every theme id in use (built-in and user).
 */
export async function importThemePackage(
  path: string,
  userDir: string,
  takenIds: Iterable<string>,
  userFonts?: UserFontsTarget,
  userIcons?: UserIconsTarget,
): Promise<ThemeImportResult> {
  const fileName = basename(path).toLowerCase();
  if (fileName.endsWith('.json') && fileName !== 'manifest.json') {
    return error('notTheme', 'Choose a theme zip, or the manifest.json inside a theme folder.');
  }
  let read: ThemeFiles | ThemeImportError;
  try {
    read = fileName === 'manifest.json' ? await readFolder(path) : await readZip(path);
  } catch (e) {
    return error('io', describeError(e));
  }
  if ('status' in read) return read;
  read.css = upgradeLegacyStylesheet(read.css);
  const cssProblem = firstStylesheetProblem(read.css);
  if (cssProblem) return error(cssProblem.code, `The stylesheet may not use ${cssProblem.detail}.`);
  // The theme's font: available already (bundled or the user's), or brought by the theme and added now.
  const fontError = (detail: string) =>
    ({ ...error('fontUnavailable', `${read.manifest.font}: ${detail}`), font: read.manifest.font }) as const;
  let added: { family: string; folder: string } | null = null;
  if (!findFont(read.manifest.font)) {
    if (read.fonts.length === 0 || userFonts === undefined) {
      return fontError('not available, and the theme does not include it.');
    }
    // The files must be the font the manifest names — checked before anything is written.
    let brought: string;
    try {
      brought = readFontFile(read.fonts[0]?.bytes ?? new Uint8Array()).family;
    } catch {
      return fontError('the included font file is not readable.');
    }
    if (!sameFamily(brought, read.manifest.font))
      return fontError(`the theme includes "${brought}" instead.`);
    const result = await addFontFamily(userFonts.dir, read.fonts, userFonts.existing);
    if (result.status === 'error') return fontError(result.message);
    added = result;
  }
  // Its rating icon: only the one the manifest names, and never over an icon the user already has.
  let iconAdded: string | null = null;
  if (read.icon !== undefined && userIcons !== undefined && read.manifest.ratingIcon !== undefined) {
    const id = typeof read.icon === 'object' && read.icon !== null && 'id' in read.icon ? read.icon.id : null;
    if (id === read.manifest.ratingIcon) {
      const adopted = await adoptIcon(userIcons.dir, userIcons.existing, read.icon).catch(() => null);
      if (adopted?.added) iconAdded = adopted.id;
    }
  }
  const result = await install(read, userDir, takenIds);
  if (result.status === 'imported') return { ...result, fontAdded: added?.family ?? null, iconAdded };
  // The theme could not be installed: the font and icon it brought go too, so nothing is left half-done.
  if (added !== null && userFonts !== undefined) {
    await rm(join(userFonts.dir, added.folder), { recursive: true, force: true }).catch(() => undefined);
  }
  if (iconAdded !== null && userIcons !== undefined) await removeIconFile(userIcons.dir, iconAdded);
  return result;
}

/**
 * Writes the theme into a staging folder, then renames it into place under the first free id: the original,
 * else `<id>-2`, `<id>-3`… An id is free when no loaded theme uses it AND no folder has that name (a user
 * folder may be named differently from its theme's id). The rename fails if the folder appeared meanwhile,
 * so even two imports at once cannot overwrite anything; a failure leaves no half-written theme behind.
 */
async function install(
  read: ThemeFiles,
  userDir: string,
  takenIds: Iterable<string>,
): Promise<ThemeImportResult> {
  const original = read.manifest.id;
  let staging: string | null = null;
  try {
    await mkdir(userDir, { recursive: true });
    const taken = new Set([...takenIds, ...(await readdir(userDir))]);
    staging = await mkdtemp(join(userDir, '.import-'));
    await writeFile(join(staging, read.manifest.stylesheet), read.css, 'utf8');
    for (let n = 1; n < 1000; n++) {
      const id = n === 1 ? original : `${original}-${String(n)}`;
      if (id.length > MAX_ID) break;
      if (taken.has(id)) continue;
      const manifest: ThemeManifest =
        n === 1
          ? read.manifest
          : {
              ...read.manifest,
              id,
              name: Object.fromEntries(
                Object.entries(read.manifest.name).map(([lang, text]) => [lang, `${text} (${String(n)})`]),
              ),
            };
      await atomicWriteFile(join(staging, 'manifest.json'), toPrettyJson(manifest));
      try {
        await rename(staging, join(userDir, id));
      } catch {
        taken.add(id); // appeared meanwhile: try the next one
        continue;
      }
      staging = null;
      return {
        status: 'imported',
        id,
        name: manifest.name,
        renamedFrom: n === 1 ? null : original,
        fontAdded: null,
        iconAdded: null,
      };
    }
    return error('invalid', `No free id for "${original}".`);
  } catch (e) {
    return error('io', describeError(e));
  } finally {
    if (staging !== null) await rm(staging, { recursive: true, force: true }).catch(() => undefined);
  }
}
