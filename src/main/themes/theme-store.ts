/**
 * Writes user themes (folders in <userData>/themes). Built-in themes are never modified: editing
 * one means saving a copy as a new user theme. Pure Node so it can be unit-tested.
 */
import { copyFile, mkdir } from 'node:fs/promises';
import { join, relative, isAbsolute } from 'node:path';
import { slugify, uniqueId } from '@core/model/ids';
import { applyThemePatch, type Theme, type ThemeManifest, type ThemePatch } from '@core/themes/manifest';
import { atomicWriteFile, toPrettyJson } from '../storage/atomic-write';

/** True when `dir` is a direct or nested child of `root` (never `root` itself). */
export function isInside(root: string, dir: string): boolean {
  const rel = relative(root, dir);
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel);
}

export async function createUserTheme(
  userDir: string,
  base: Theme,
  patch: ThemePatch,
  name: string,
  takenIds: Iterable<string>,
): Promise<ThemeManifest> {
  const cleanName = name.trim().slice(0, 60);
  const id = uniqueId(slugify(cleanName || `${base.manifest.id}-custom`), takenIds);
  const manifest = applyThemePatch(
    {
      ...base.manifest,
      id,
      name: { en: cleanName, es: cleanName, pt: cleanName },
      version: '1.0.0',
    },
    patch,
  );
  const dir = join(userDir, id);
  await mkdir(dir, { recursive: true });
  if (base.dir === undefined) throw new Error('The base theme folder is unknown.');
  await copyFile(join(base.dir, base.manifest.stylesheet), join(dir, manifest.stylesheet));
  await atomicWriteFile(join(dir, 'manifest.json'), toPrettyJson(manifest));
  return manifest;
}

export async function updateUserTheme(
  userDir: string,
  theme: Theme,
  patch: ThemePatch,
): Promise<ThemeManifest> {
  if (theme.source !== 'user' || theme.dir === undefined || !isInside(userDir, theme.dir)) {
    throw new Error('Only user themes can be modified; save a copy instead.');
  }
  const manifest = applyThemePatch(theme.manifest, patch);
  await atomicWriteFile(join(theme.dir, 'manifest.json'), toPrettyJson(manifest));
  return manifest;
}
