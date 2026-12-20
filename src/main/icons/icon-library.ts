/**
 * The user's rating icons (backlog item 8, ADR 0024): `<userData>/icons/<id>.json`, one file per icon with
 * its name, unit names per language and the shapes `iconFromSvg` produced. Files are validated on every load
 * (a copied or edited file is untrusted); an icon is never written over another one. Pure Node (no
 * Electron) so it is unit-tested with temp folders.
 */
import { lstat, mkdir, readdir, readFile, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { uniqueId } from '@core/model/ids';
import { IconSvgException, iconFromSvg, MAX_SVG_CHARS, type IconSvgError } from '@core/rating/icon-svg';
import { ratingIconSchema, type RatingIcon } from '@core/rating/icon';
import { atomicWriteFile, toPrettyJson } from '../storage/atomic-write';

/** An SVG file larger than this is refused before it is read. */
export const MAX_SVG_FILE_BYTES = MAX_SVG_CHARS;
/** A stored icon file (shapes are at most a few hundred KB). */
export const MAX_ICON_FILE_BYTES = 1024 * 1024;
export const ICON_FILE = /^[a-z0-9][a-z0-9-]*\.json$/;

export const ICON_ADD_ERRORS = [
  'notSvg',
  'noShapes',
  'strokesOnly',
  'tooComplex',
  'badPath',
  'aspect',
  'tooLarge',
  'invalid',
  'io',
] as const;
export type IconAddError = (typeof ICON_ADD_ERRORS)[number];

export type IconAddResult =
  { status: 'added'; icon: RatingIcon } | { status: 'error'; reason: IconAddError; message: string };

export interface IconLoadError {
  file: string;
  message: string;
}

const fail = (reason: IconAddError, message: string): IconAddResult => ({ status: 'error', reason, message });

/** Every valid icon in `dir`, sorted by name; broken files are reported, not fatal (like themes and fonts). */
export async function loadUserIcons(dir: string): Promise<{ icons: RatingIcon[]; errors: IconLoadError[] }> {
  const names = await readdir(dir).catch(() => [] as string[]);
  const icons: RatingIcon[] = [];
  const errors: IconLoadError[] = [];
  for (const file of names.filter((n) => ICON_FILE.test(n))) {
    try {
      const path = join(dir, file);
      if ((await lstat(path)).isSymbolicLink()) throw new Error('A link, not a file.');
      if ((await stat(path)).size > MAX_ICON_FILE_BYTES) throw new Error('Too large.');
      const icon = ratingIconSchema.parse(JSON.parse(await readFile(path, 'utf8')));
      // The id is the file name: a renamed file cannot pretend to be another icon.
      if (`${icon.id}.json` !== file) throw new Error(`The id "${icon.id}" does not match the file name.`);
      icons.push(icon);
    } catch (error) {
      errors.push({
        file,
        message:
          error instanceof z.ZodError
            ? z.prettifyError(error)
            : error instanceof Error
              ? error.message
              : String(error),
      });
    }
  }
  icons.sort((a, b) => a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1));
  return { icons, errors };
}

/** Trimmed unit names, empty ones left out. */
export function cleanUnits(units: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(units)
      .map(([k, v]) => [k, v.trim()] as const)
      .filter(([, v]) => v !== ''),
  );
}

/** Writes an icon under a new id (`<name-slug>`, else `-2`, `-3`…). Never replaces a file. */
async function store(dir: string, icon: Omit<RatingIcon, 'id'>, preferredId: string): Promise<RatingIcon> {
  await mkdir(dir, { recursive: true });
  const taken = new Set((await readdir(dir)).map((n) => n.replace(/\.json$/, '')));
  const id = uniqueId(preferredId, taken);
  const full = ratingIconSchema.parse({ ...icon, id });
  await atomicWriteFile(join(dir, `${id}.json`), toPrettyJson(full));
  return full;
}

/** Reads an SVG file's text, keeps its filled shapes and adds the icon to the library. */
export async function addIcon(
  dir: string,
  svgText: string,
  details: { name: string; units: Record<string, string> },
): Promise<IconAddResult> {
  let geometry;
  try {
    geometry = iconFromSvg(svgText);
  } catch (error) {
    if (error instanceof IconSvgException) return fail(error.reason satisfies IconSvgError, error.message);
    return fail('invalid', error instanceof Error ? error.message : String(error));
  }
  const candidate = {
    schemaVersion: 1 as const,
    name: details.name.trim(),
    units: cleanUnits(details.units),
    width: geometry.width,
    shapes: geometry.shapes,
  };
  const check = ratingIconSchema.safeParse({ ...candidate, id: 'x' });
  if (!check.success) return fail('invalid', z.prettifyError(check.error));
  try {
    return { status: 'added', icon: await store(dir, candidate, candidate.name) };
  } catch (error) {
    return fail('io', error instanceof Error ? error.message : String(error));
  }
}

/**
 * Renames an icon or changes its unit names; its shapes and id stay. Unit names in other languages (an icon
 * from a zip may have them) are kept; a name sent empty is removed.
 */
export async function updateIcon(
  dir: string,
  existing: readonly RatingIcon[],
  id: string,
  details: { name: string; units: Record<string, string> },
): Promise<
  { status: 'saved'; icon: RatingIcon } | { status: 'notFound' } | { status: 'error'; message: string }
> {
  const icon = existing.find((i) => i.id === id);
  if (!icon) return { status: 'notFound' };
  const parsed = ratingIconSchema.safeParse({
    ...icon,
    name: details.name.trim(),
    units: cleanUnits({ ...icon.units, ...details.units }),
  });
  if (!parsed.success) return { status: 'error', message: z.prettifyError(parsed.error) };
  await atomicWriteFile(join(dir, `${id}.json`), toPrettyJson(parsed.data));
  return { status: 'saved', icon: parsed.data };
}

/**
 * An icon carried by a theme or project zip: validated, and added under its own id when the library does not
 * have that id yet. An icon already there is kept, never replaced. Returns the id now usable, or null.
 */
export async function adoptIcon(
  dir: string,
  existing: readonly RatingIcon[],
  value: unknown,
): Promise<{ id: string; added: boolean } | null> {
  const parsed = ratingIconSchema.safeParse(value);
  if (!parsed.success) return null;
  const icon = parsed.data;
  if (existing.some((i) => i.id === icon.id)) return { id: icon.id, added: false };
  await mkdir(dir, { recursive: true });
  const path = join(dir, `${icon.id}.json`);
  if (
    await stat(path).then(
      () => true,
      () => false,
    )
  )
    return { id: icon.id, added: false };
  await atomicWriteFile(path, toPrettyJson(icon));
  return { id: icon.id, added: true };
}

/** Removes an icon file that `adoptIcon` added (rollback of a failed import). */
export async function removeIconFile(dir: string, id: string): Promise<void> {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) return;
  await rm(join(dir, `${id}.json`), { force: true }).catch(() => undefined);
}
