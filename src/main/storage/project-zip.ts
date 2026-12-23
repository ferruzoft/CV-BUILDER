/**
 * Whole-project archive: everything needed to move the CV to another computer or keep it safe.
 *
 *   cv-builder-project.json   marker (format, version, export time)
 *   cv.json                   the project (current schema)
 *   themes/<id>/manifest.json user themes (manifest + its stylesheet only)
 *   themes/<id>/<style>.css
 *   fonts/<folder>/<Style>.ttf  the user's fonts those themes use (ADR 0022)
 *   icons/<id>.json           the user's rating icons (ADR 0024; small, so all of them travel)
 *
 * Importing treats the zip as untrusted: size limits (compressed and uncompressed), no absolute or
 * `..` paths, only the files listed above, manifests validated, and an existing user theme is never
 * overwritten. Pure Node (no Electron) so it is unit-tested with temp folders.
 */
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import JSZip from 'jszip';
import { sameFamily } from '@core/themes/fonts';
import { themeManifestSchema } from '@core/themes/manifest';
import { firstStylesheetProblem, upgradeLegacyStylesheet } from '@core/themes/stylesheet-policy';
import { addFontFamily, loadUserFonts, MAX_FONT_FILE_BYTES } from '../fonts/font-library';
import { adoptIcon, loadUserIcons, MAX_ICON_FILE_BYTES } from '../icons/icon-library';
import { MAX_STYLESHEET_BYTES } from '../themes/theme-registry';
import { atomicWriteFile } from './atomic-write';
import { MAX_IMPORT_BYTES, type ImportResult, type ProjectStore } from './project-store';
import { describeError } from '../error-text';

export const ZIP_MARKER = 'cv-builder-project.json';
export const MAX_ZIP_BYTES = 30 * 1024 * 1024;
const MAX_UNZIPPED_BYTES = 60 * 1024 * 1024;
const MAX_ENTRIES = 500;
const MAX_THEME_FILE = 1024 * 1024;

const THEME_FILE = /^themes\/([a-z0-9][a-z0-9-]*)\/([\w.-]+)$/;
const FONT_FILE = /^fonts\/([a-z0-9][a-z0-9-]*)\/([\w.-]+\.ttf)$/i;
const ICON_ENTRY = /^icons\/([a-z0-9][a-z0-9-]*)\.json$/;

/**
 * Number of entries an archive declares in its end-of-central-directory record, read from its last bytes (65535
 * for Zip64, which a project zip never needs); null when there is no such record. Lets an archive of 100 000 empty entries be refused before
 * the zip library parses its whole directory (SA-20261223-19).
 */
export function zipEntryCount(bytes: Uint8Array): number | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const lowest = Math.max(0, bytes.length - 22 - 0xffff);
  for (let at = bytes.length - 22; at >= lowest; at--) {
    if (view.getUint32(at, true) === 0x06054b50) {
      // 0xffff also marks Zip64; either way more than a project zip may hold (found in review).
      return view.getUint16(at + 10, true);
    }
  }
  return null;
}

export async function exportProjectZip(
  store: ProjectStore,
  userThemesDir: string,
  target: string,
  now: Date = new Date(),
  userFontsDir?: string,
  userIconsDir?: string,
): Promise<{ size: number; themes: string[] }> {
  const zip = new JSZip();
  zip.file(
    ZIP_MARKER,
    `${JSON.stringify({ format: 'cv-builder-project', version: 1, exportedAt: now.toISOString() }, null, 2)}\n`,
  );
  zip.file('cv.json', await readFile(store.cvPath));
  const themes: string[] = [];
  const fontsUsed = new Set<string>();
  // No user themes folder yet: nothing to add.
  const entries = await readdir(userThemesDir).catch(() => [] as string[]);
  for (const id of entries) {
    const dir = join(userThemesDir, id);
    try {
      if (!(await stat(dir)).isDirectory()) continue;
      const manifest = themeManifestSchema.safeParse(
        JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8')),
      );
      if (!manifest.success || manifest.data.id !== id) continue;
      zip.file(`themes/${id}/manifest.json`, await readFile(join(dir, 'manifest.json')));
      zip.file(
        `themes/${id}/${manifest.data.stylesheet}`,
        await readFile(join(dir, manifest.data.stylesheet)),
      );
      themes.push(id);
      fontsUsed.add(manifest.data.font);
    } catch {
      // A broken theme folder is skipped; the theme registry reports it in the app.
    }
  }
  // The user's fonts those themes name travel with them.
  if (userFontsDir !== undefined) {
    const { fonts } = await loadUserFonts(userFontsDir);
    for (const font of fonts.filter((f) => [...fontsUsed].some((used) => sameFamily(used, f.family)))) {
      const files = Object.values(font.files).map((file) => `fonts/${file}`);
      // Only folders the import accepts back (the app's own slugs); a hand-made "My Font" is left out.
      if (!files.every((name) => FONT_FILE.test(name))) continue;
      for (const file of Object.values(font.files)) {
        zip.file(`fonts/${file}`, await readFile(join(userFontsDir, file)));
      }
    }
  }
  if (userIconsDir !== undefined) {
    for (const icon of (await loadUserIcons(userIconsDir)).icons) {
      zip.file(`icons/${icon.id}.json`, `${JSON.stringify(icon, null, 2)}\n`);
    }
  }
  const bytes = await zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  await atomicWriteFile(target, bytes);
  return { size: bytes.byteLength, themes };
}

export type ZipImportResult =
  | (Extract<ImportResult, { status: 'imported' }> & {
      themesImported: string[];
      themesSkipped: string[];
      /** Font families added to the user's fonts (those already there are kept). */
      fontsImported: string[];
      /** Rating icons added to the user's icons (an icon id already there is kept). */
      iconsImported: string[];
    })
  | { status: 'error'; reason: 'tooLarge' | 'corrupt' | 'invalid' | 'newerVersion' | 'io'; message: string };

class TooLarge extends Error {}

/**
 * Unpacks one entry counting the bytes REALLY produced (the sizes a zip declares can lie, and JSZip only
 * checks them after unpacking everything). Stops as soon as the entry or the whole archive is too big.
 */
function readEntry(file: JSZip.JSZipObject, budget: { left: number }, maxBytes: number): Promise<string> {
  return readEntryBytes(file, budget, maxBytes).then((b) => b.toString('utf8'));
}

function readEntryBytes(
  file: JSZip.JSZipObject,
  budget: { left: number },
  maxBytes: number,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let done = false;
    const stream = file.nodeStream('nodebuffer');
    stream.on('data', (chunk: Buffer) => {
      if (done) return;
      size += chunk.length;
      budget.left -= chunk.length;
      if (size > maxBytes || budget.left < 0) {
        done = true;
        stream.pause();
        stream.removeAllListeners('data');
        reject(new TooLarge(`${file.name} is too large once unpacked.`));
        return;
      }
      chunks.push(chunk);
    });
    stream.on('error', (error: Error) => {
      if (!done) reject(error);
      done = true;
    });
    stream.on('end', () => {
      if (!done) resolve(Buffer.concat(chunks));
      done = true;
    });
  });
}

/** Uncompressed size JSZip read from the central directory (not part of its public types). */
function uncompressedSize(file: JSZip.JSZipObject): number {
  const data = (file as unknown as { _data?: { uncompressedSize?: number } })._data;
  return data?.uncompressedSize ?? 0;
}

export async function importProjectZip(
  store: ProjectStore,
  userThemesDir: string,
  zipPath: string,
  userFontsDir?: string,
  userIconsDir?: string,
): Promise<ZipImportResult> {
  let bytes: Buffer;
  try {
    if ((await stat(zipPath)).size > MAX_ZIP_BYTES) {
      return {
        status: 'error',
        reason: 'tooLarge',
        message: `File larger than ${String(MAX_ZIP_BYTES)} bytes.`,
      };
    }
    bytes = await readFile(zipPath);
  } catch (error) {
    return { status: 'error', reason: 'io', message: describeError(error) };
  }

  if ((zipEntryCount(bytes) ?? 0) > MAX_ENTRIES) {
    return { status: 'error', reason: 'tooLarge', message: 'The archive has too many entries.' };
  }
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(bytes);
  } catch {
    return { status: 'error', reason: 'corrupt', message: 'Not a zip file.' };
  }
  // A name the zip library had to clean (`../../cv.json`) is refused, not read under its cleaned name (SA-20261223-15).
  if (
    Object.values(zip.files).some(
      (f) => f.unsafeOriginalName !== undefined && f.unsafeOriginalName !== f.name,
    )
  ) {
    return { status: 'error', reason: 'invalid', message: 'The archive has an entry with an unsafe name.' };
  }
  const files = Object.values(zip.files).filter((f) => !f.dir);
  if (files.length > MAX_ENTRIES || files.reduce((n, f) => n + uncompressedSize(f), 0) > MAX_UNZIPPED_BYTES) {
    return { status: 'error', reason: 'tooLarge', message: 'The archive is too large once unpacked.' };
  }
  const allowed = (name: string) =>
    name === ZIP_MARKER ||
    name === 'cv.json' ||
    THEME_FILE.test(name) ||
    FONT_FILE.test(name) ||
    ICON_ENTRY.test(name);
  const unexpected = files.find((f) => !allowed(f.name));
  if (unexpected) {
    return {
      status: 'error',
      reason: 'invalid',
      message: `Unexpected file in the archive: ${unexpected.name}`,
    };
  }
  const cv = zip.file('cv.json');
  if (!zip.file(ZIP_MARKER) || !cv) {
    return { status: 'error', reason: 'invalid', message: 'Not a CV Builder project archive.' };
  }

  const budget = { left: MAX_UNZIPPED_BYTES };
  const tooLarge = (error: TooLarge) =>
    ({ status: 'error', reason: 'tooLarge', message: error.message }) as const;
  let json: unknown;
  try {
    json = JSON.parse((await readEntry(cv, budget, MAX_IMPORT_BYTES)).replace(/^\uFEFF/, ''));
  } catch (error) {
    if (error instanceof TooLarge) return tooLarge(error);
    return {
      status: 'error',
      reason: 'corrupt',
      message: describeError(error),
    };
  }

  // Themes first (validated); the project is only replaced if it is valid too.
  const byTheme = new Map<string, Map<string, JSZip.JSZipObject>>();
  for (const f of files) {
    const m = THEME_FILE.exec(f.name);
    if (!m?.[1] || !m[2]) continue;
    const entry = byTheme.get(m[1]) ?? new Map<string, JSZip.JSZipObject>();
    entry.set(m[2], f);
    byTheme.set(m[1], entry);
  }
  const themesImported: string[] = [];
  const themesSkipped: string[] = [];
  const toWrite: { id: string; files: [string, string][] }[] = [];
  for (const [id, entry] of byTheme) {
    const manifestFile = entry.get('manifest.json');
    if (!manifestFile) {
      themesSkipped.push(id);
      continue;
    }
    let parsed: ReturnType<typeof themeManifestSchema.safeParse>;
    try {
      parsed = themeManifestSchema.safeParse(
        JSON.parse(await readEntry(manifestFile, budget, MAX_THEME_FILE)),
      );
    } catch (error) {
      if (error instanceof TooLarge) return tooLarge(error);
      themesSkipped.push(id);
      continue;
    }
    const css = parsed.success ? entry.get(parsed.data.stylesheet) : undefined;
    if (!parsed.success || parsed.data.id !== id || !css || entry.size !== 2) {
      themesSkipped.push(id);
      continue;
    }
    const exists = await stat(join(userThemesDir, id)).then(
      () => true,
      () => false,
    );
    if (exists) {
      themesSkipped.push(id);
      continue;
    }
    try {
      const cssText = upgradeLegacyStylesheet(await readEntry(css, budget, MAX_THEME_FILE));
      // The same rules as a theme imported on its own, so the registry will load what is written (ADR 0035).
      if (Buffer.byteLength(cssText) > MAX_STYLESHEET_BYTES || firstStylesheetProblem(cssText)) {
        themesSkipped.push(id);
        continue;
      }
      toWrite.push({
        id,
        files: [
          ['manifest.json', await readEntry(manifestFile, budget, MAX_THEME_FILE)],
          [parsed.data.stylesheet, cssText],
        ],
      });
    } catch (error) {
      if (error instanceof TooLarge) return tooLarge(error);
      themesSkipped.push(id);
    }
  }

  // Fonts are read (within the budget) before anything changes; they are added after the project.
  const byFont = new Map<string, { name: string; bytes: Uint8Array }[]>();
  for (const f of files) {
    const m = FONT_FILE.exec(f.name);
    if (!m?.[1] || !m[2]) continue;
    try {
      const bytes = new Uint8Array(await readEntryBytes(f, budget, MAX_FONT_FILE_BYTES));
      byFont.set(m[1], [...(byFont.get(m[1]) ?? []), { name: m[2], bytes }]);
    } catch (error) {
      if (error instanceof TooLarge) return tooLarge(error);
      return {
        status: 'error',
        reason: 'corrupt',
        message: describeError(error),
      };
    }
  }

  // Icons too: read and parsed now, validated and added after the project.
  const icons: unknown[] = [];
  for (const f of files) {
    if (!ICON_ENTRY.test(f.name)) continue;
    try {
      icons.push(JSON.parse(await readEntry(f, budget, MAX_ICON_FILE_BYTES)));
    } catch (error) {
      if (error instanceof TooLarge) return tooLarge(error);
      // A damaged icon is skipped; the project does not depend on it (stars are drawn instead).
    }
  }

  const result = await store.importJson(json, 'before-import-zip');
  if (result.status === 'error') return result;
  const iconsImported: string[] = [];
  if (userIconsDir !== undefined) {
    const existing = (await loadUserIcons(userIconsDir)).icons;
    for (const icon of icons) {
      const adopted = await adoptIcon(userIconsDir, existing, icon);
      if (adopted?.added) iconsImported.push(adopted.id);
    }
  }
  const fontsImported: string[] = [];
  if (userFontsDir !== undefined) {
    for (const fontFiles of byFont.values()) {
      // Validated like any font the user adds; one already installed (or bundled) is simply kept.
      const added = await addFontFamily(userFontsDir, fontFiles, (await loadUserFonts(userFontsDir)).fonts);
      if (added.status === 'added') fontsImported.push(added.family);
    }
  }
  for (const theme of toWrite) {
    const dir = join(userThemesDir, theme.id);
    await mkdir(dir, { recursive: true });
    for (const [name, content] of theme.files) await writeFile(join(dir, name), content, 'utf8');
    themesImported.push(theme.id);
  }
  return { ...result, themesImported, themesSkipped, fontsImported, iconsImported };
}
