/**
 * The user's fonts (backlog item 7, ADR 0022): `<userData>/fonts/<family-slug>/` holding `font.json` and the
 * TrueType files (`Regular.ttf`, `Bold.ttf`, `Italic.ttf`, `BoldItalic.ttf`). Adding a family reads each file
 * (names, style, embedding permission, metrics, character coverage) and refuses with a precise reason; a
 * family is written to a staging folder and renamed into place, never over an existing one. Pure Node (no
 * Electron) so it is unit-tested with temp folders.
 */
import { mkdir, mkdtemp, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { slugify } from '@core/model/ids';
import { FontFileError, readFontFile, REQUIRED_CHARACTERS, type FontFileInfo } from '@core/themes/font-file';
import {
  BUNDLED_FONTS,
  isSafeFamilyName,
  SAFE_FAMILY_NAME,
  sameFamily,
  type FontFamily,
} from '@core/themes/fonts';
import { atomicWriteFile, toPrettyJson } from '../storage/atomic-write';

export const MAX_FONT_FILE_BYTES = 10 * 1024 * 1024;
export const FONT_STYLES = ['regular', 'bold', 'italic', 'boldItalic'] as const;
export type FontStyle = (typeof FONT_STYLES)[number];

const STYLE_FILE: Record<FontStyle, string> = {
  regular: 'Regular.ttf',
  bold: 'Bold.ttf',
  italic: 'Italic.ttf',
  boldItalic: 'BoldItalic.ttf',
};

const fileName = z.string().regex(/^[\w.-]+\.ttf$/);
const fontJsonSchema = z.strictObject({
  family: z.string().regex(SAFE_FAMILY_NAME),
  category: z.enum(['sans-serif', 'serif']),
  lineRatio: z.number().min(0.5).max(3),
  license: z.string().max(2000),
  files: z.strictObject({
    regular: fileName,
    bold: fileName.optional(),
    italic: fileName.optional(),
    boldItalic: fileName.optional(),
  }),
});
export type FontJson = z.infer<typeof fontJsonSchema>;

export const FONT_ADD_ERRORS = [
  'notFont',
  'postscriptOutlines',
  'restricted',
  'missingCharacters',
  'mixedFamilies',
  'noRegular',
  'duplicateStyle',
  'bundled',
  'exists',
  'tooLarge',
  'io',
] as const;
export type FontAddError = (typeof FONT_ADD_ERRORS)[number];

export type FontAddResult =
  | { status: 'added'; family: string; styles: FontStyle[]; /** Its folder in the library. */ folder: string }
  | { status: 'error'; reason: FontAddError; message: string; detail?: string[] };

const fail = (reason: FontAddError, message: string, detail?: string[]): FontAddResult => ({
  status: 'error',
  reason,
  message,
  ...(detail ? { detail } : {}),
});

export interface FontLoadError {
  folder: string;
  message: string;
}

/** Every valid family in `dir`; broken folders are reported, not fatal (like themes). */
export async function loadUserFonts(dir: string): Promise<{ fonts: FontFamily[]; errors: FontLoadError[] }> {
  const fonts: FontFamily[] = [];
  const errors: FontLoadError[] = [];
  let entries: string[];
  try {
    entries = (await readdir(dir, { withFileTypes: true }))
      .filter((e) => e.isDirectory() && !e.name.startsWith('.'))
      .map((e) => e.name);
  } catch {
    return { fonts, errors };
  }
  for (const folder of entries) {
    try {
      const parsed = fontJsonSchema.safeParse(
        JSON.parse(await readFile(join(dir, folder, 'font.json'), 'utf8')),
      );
      if (!parsed.success) throw new Error(z.prettifyError(parsed.error));
      const json = parsed.data;
      for (const file of Object.values(json.files)) {
        if (file !== undefined) await stat(join(dir, folder, file));
      }
      if (BUNDLED_FONTS.some((b) => sameFamily(b.family, json.family))) {
        throw new Error(`"${json.family}" is already included with the app.`);
      }
      if (fonts.some((f) => sameFamily(f.family, json.family))) {
        throw new Error(`A font named "${json.family}" already exists.`);
      }
      const files = Object.fromEntries(
        Object.entries(json.files).map(([style, file]) => [style, `${folder}/${file}`]),
      ) as FontFamily['files'];
      fonts.push({
        family: json.family,
        source: 'user',
        category: json.category,
        lineRatio: json.lineRatio,
        license: json.license,
        files,
      });
    } catch (error) {
      errors.push({
        folder: join(dir, folder),
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return { fonts, errors };
}

function styleOf(info: FontFileInfo): FontStyle {
  if (info.bold) return info.italic ? 'boldItalic' : 'bold';
  return info.italic ? 'italic' : 'regular';
}

/**
 * Adds one family from its files (1 to 4: regular plus any of bold, italic, bold italic). `existing` are the
 * user's fonts already installed.
 */
export async function addFontFamily(
  dir: string,
  files: readonly { name: string; bytes: Uint8Array }[],
  existing: readonly FontFamily[],
): Promise<FontAddResult> {
  if (files.length === 0 || files.length > 4) {
    return fail('notFont', 'Choose from one to four font files of the same family.');
  }
  const read: { name: string; bytes: Uint8Array; info: FontFileInfo }[] = [];
  for (const file of files) {
    if (file.bytes.byteLength > MAX_FONT_FILE_BYTES)
      return fail('tooLarge', `${file.name} is larger than 10 MB.`);
    let info: FontFileInfo;
    try {
      info = readFontFile(file.bytes);
    } catch (error) {
      return fail(
        'notFont',
        `${file.name}: ${error instanceof FontFileError ? error.message : 'not a font file.'}`,
      );
    }
    if (info.outlines !== 'truetype') {
      return fail(
        'postscriptOutlines',
        `${file.name} has PostScript (CFF) outlines, which Word cannot embed.`,
      );
    }
    if (info.embedding === 'restricted' || info.embedding === 'bitmapOnly') {
      return fail('restricted', `${file.name}: its licence does not allow embedding it in documents.`);
    }
    read.push({ ...file, info });
  }
  const family = read[0]?.info.family ?? '';
  if (!isSafeFamilyName(family)) {
    return fail(
      'notFont',
      'The font’s family name has characters the app does not accept (quotes, brackets…).',
    );
  }
  if (read.some((r) => !sameFamily(r.info.family, family))) {
    return fail('mixedFamilies', 'The files belong to different families.', [
      ...new Set(read.map((r) => r.info.family)),
    ]);
  }
  if (BUNDLED_FONTS.some((b) => sameFamily(b.family, family))) {
    return fail('bundled', `"${family}" is already included with the app.`);
  }
  if (existing.some((f) => sameFamily(f.family, family))) {
    return fail('exists', `"${family}" is already in your fonts; delete it first to replace it.`);
  }
  const byStyle = new Map<FontStyle, (typeof read)[number]>();
  for (const r of read) {
    const style = styleOf(r.info);
    if (byStyle.has(style))
      return fail('duplicateStyle', `Two files are ${style}: ${byStyle.get(style)?.name ?? ''}, ${r.name}.`);
    byStyle.set(style, r);
  }
  const regular = byStyle.get('regular');
  if (!regular) return fail('noRegular', 'The regular (upright, normal weight) file is required.');
  let missing: string[];
  try {
    missing = [...new Set(read.flatMap((r) => r.info.missing(REQUIRED_CHARACTERS)))];
  } catch (error) {
    return fail('notFont', error instanceof Error ? error.message : 'The font is damaged.');
  }
  if (missing.length > 0) {
    return fail('missingCharacters', `The font lacks characters a CV needs: ${missing.join(' ')}`, missing);
  }

  const json: FontJson = {
    family,
    category: regular.info.category,
    lineRatio: regular.info.lineRatio,
    license: regular.info.license,
    files: Object.fromEntries(
      [...byStyle.keys()].map((style) => [style, STYLE_FILE[style]]),
    ) as FontJson['files'],
  };
  // What is written must load again at the next start (SA-20261223-16): a font the loader would refuse is refused now.
  const valid = fontJsonSchema.safeParse(json);
  if (!valid.success) {
    return fail(
      'notFont',
      `The font's measurements are outside what the app can lay out (${z.prettifyError(valid.error)}).`,
    );
  }
  let staging: string | null = null;
  try {
    await mkdir(dir, { recursive: true });
    staging = await mkdtemp(join(dir, '.add-'));
    for (const [style, r] of byStyle) await writeFile(join(staging, STYLE_FILE[style]), r.bytes);
    await atomicWriteFile(join(staging, 'font.json'), toPrettyJson(json));
    const taken = new Set(await readdir(dir));
    const base = slugify(family) || 'font';
    for (let n = 1; n < 100; n++) {
      const folder = n === 1 ? base : `${base}-${String(n)}`;
      if (taken.has(folder)) continue;
      try {
        await rename(staging, join(dir, folder));
      } catch {
        taken.add(folder);
        continue;
      }
      staging = null;
      return { status: 'added', family, styles: FONT_STYLES.filter((s) => byStyle.has(s)), folder };
    }
    return fail('io', 'No free folder name for the font.');
  } catch (error) {
    return fail('io', error instanceof Error ? error.message : String(error));
  } finally {
    if (staging !== null) await rm(staging, { recursive: true, force: true }).catch(() => undefined);
  }
}
