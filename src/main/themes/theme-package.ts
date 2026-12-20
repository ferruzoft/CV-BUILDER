/**
 * Sharing one theme (backlog item 6, ADR 0021): a zip with
 *
 *   cv-builder-theme.json   marker (format, version)
 *   manifest.json           the theme's manifest
 *   <stylesheet>.css        its stylesheet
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
import { findFont } from '@core/themes/fonts';
import { themeManifestSchema, type Theme, type ThemeManifest } from '@core/themes/manifest';
import { atomicWriteFile, toPrettyJson } from '../storage/atomic-write';
import { MAX_STYLESHEET_BYTES } from './theme-registry';

export const THEME_MARKER = 'cv-builder-theme.json';
const MAX_ZIP_BYTES = 2 * 1024 * 1024;
const MAX_MANIFEST_BYTES = 64 * 1024;
const MAX_ENTRIES = 10;
/** Files a theme author may add for people (not copied into the app). */
const IGNORED = /^(readme(\.md|\.txt)?|licen[cs]e(\.md|\.txt)?)$/i;

export const THEME_IMPORT_ERRORS = [
  'tooLarge',
  'corrupt',
  'invalid',
  'notTheme',
  'remoteContent',
  'io',
] as const;

export interface ThemeImportError {
  status: 'error';
  reason: (typeof THEME_IMPORT_ERRORS)[number];
  message: string;
}

export type ThemeImportResult =
  | { status: 'imported'; id: string; name: ThemeManifest['name']; renamedFrom: string | null }
  | ThemeImportError;

interface ThemeFiles {
  manifest: ThemeManifest;
  css: string;
}

class TooLarge extends Error {}

/**
 * A stylesheet that loads anything from elsewhere (`@import`, `url(` other than `data:` or `#fragment`):
 * refused, because exported HTML would fetch it when opened — a tracker hidden in a shared theme.
 */
const REMOTE_CSS = /@import|url\(\s*(?![\s'"]*(?:data:|#))/i;

/** Longest id the manifest schema accepts. */
const MAX_ID = 80;

const error = (reason: ThemeImportError['reason'], message: string): ThemeImportError => ({
  status: 'error',
  reason,
  message,
});

/** Writes `theme` as a shareable zip at `target`. Built-in themes can be shared too (as a starting point). */
export async function exportThemePackage(theme: Theme, target: string): Promise<{ size: number }> {
  const zip = new JSZip();
  zip.file(THEME_MARKER, `${JSON.stringify({ format: 'cv-builder-theme', version: 1 }, null, 2)}\n`);
  zip.file('manifest.json', toPrettyJson(theme.manifest));
  zip.file(theme.manifest.stylesheet, theme.css);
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
  if (!findFont(parsed.data.font)) {
    return error('invalid', `Font "${parsed.data.font}" is not available in this app.`);
  }
  return parsed.data;
}

/** Unpacks one entry counting the bytes really produced (declared sizes in a zip can lie). */
function readEntry(file: JSZip.JSZipObject, maxBytes: number): Promise<string> {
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
      if (!done) resolve(Buffer.concat(chunks).toString('utf8'));
      done = true;
    });
  });
}

async function readZip(path: string): Promise<ThemeFiles | ThemeImportError> {
  if ((await stat(path)).size > MAX_ZIP_BYTES) return error('tooLarge', 'The theme file is too large.');
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(await readFile(path));
  } catch {
    return error('corrupt', 'Not a zip file.');
  }
  const files = Object.values(zip.files).filter((f) => !f.dir);
  if (files.length > MAX_ENTRIES) return error('invalid', 'Too many files for a theme.');
  // JSZip cleans names such as "../x" itself; a zip that needed it is refused all the same.
  if (files.some((f) => f.unsafeOriginalName !== undefined && f.unsafeOriginalName !== f.name)) {
    return error('invalid', 'The theme zip contains unsafe file paths.');
  }
  if (files.some((f) => f.name.includes('/') || f.name.includes('\\'))) {
    return error('invalid', 'A theme zip holds its files at the top level, without folders.');
  }
  const manifestFile = zip.file('manifest.json');
  if (!manifestFile) {
    return zip.file('cv.json')
      ? error('notTheme', 'This is a project, not a theme.')
      : error('invalid', 'No manifest.json.');
  }
  try {
    const manifest = parseManifest(await readEntry(manifestFile, MAX_MANIFEST_BYTES));
    if ('status' in manifest) return manifest;
    const allowed = new Set([THEME_MARKER, 'manifest.json', manifest.stylesheet]);
    const unexpected = files.find((f) => !allowed.has(f.name) && !IGNORED.test(f.name));
    if (unexpected) return error('invalid', `Unexpected file in the theme: ${unexpected.name}`);
    const cssFile = zip.file(manifest.stylesheet);
    if (!cssFile) return error('invalid', `The stylesheet ${manifest.stylesheet} is missing.`);
    return { manifest, css: await readEntry(cssFile, MAX_STYLESHEET_BYTES) };
  } catch (e) {
    if (e instanceof TooLarge) return error('tooLarge', e.message);
    return error('corrupt', e instanceof Error ? e.message : String(e));
  }
}

async function readSmallFile(path: string, maxBytes: number): Promise<string> {
  // A link could point anywhere on the computer: a theme folder holds real files only.
  if ((await lstat(path)).isSymbolicLink()) throw new Error(`${basename(path)} is a link, not a file.`);
  if ((await stat(path)).size > maxBytes) throw new TooLarge(`${basename(path)} is too large.`);
  return readFile(path, 'utf8');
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
    return { manifest, css };
  } catch (e) {
    if (e instanceof TooLarge) return error('tooLarge', e.message);
    return error('io', e instanceof Error ? e.message : String(e));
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
): Promise<ThemeImportResult> {
  const fileName = basename(path).toLowerCase();
  if (fileName.endsWith('.json') && fileName !== 'manifest.json') {
    return error('notTheme', 'Choose a theme zip, or the manifest.json inside a theme folder.');
  }
  let read: ThemeFiles | ThemeImportError;
  try {
    read = fileName === 'manifest.json' ? await readFolder(path) : await readZip(path);
  } catch (e) {
    return error('io', e instanceof Error ? e.message : String(e));
  }
  if ('status' in read) return read;
  if (REMOTE_CSS.test(read.css)) {
    return error(
      'remoteContent',
      'The stylesheet loads files from elsewhere (@import or url()), which themes may not do.',
    );
  }
  return install(read, userDir, takenIds);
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
      return { status: 'imported', id, name: manifest.name, renamedFrom: n === 1 ? null : original };
    }
    return error('invalid', `No free id for "${original}".`);
  } catch (e) {
    return error('io', e instanceof Error ? e.message : String(e));
  } finally {
    if (staging !== null) await rm(staging, { recursive: true, force: true }).catch(() => undefined);
  }
}
