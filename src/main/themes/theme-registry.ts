/**
 * Discovers themes: built-in (shipped with the app) and user themes (<userData>/themes).
 * Each theme is a folder with manifest.json + stylesheet. Invalid folders are reported, not fatal.
 * Pure Node (no Electron) so it can be unit-tested.
 */
import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { findFont } from '@core/themes/fonts';
import { themeManifestSchema, type Theme } from '@core/themes/manifest';
import { firstStylesheetProblem, upgradeLegacyStylesheet } from '@core/themes/stylesheet-policy';
import { describeError } from '../error-text';

export const MAX_STYLESHEET_BYTES = 256 * 1024;

export interface ThemeLoadError {
  folder: string;
  message: string;
}

export interface ThemeRegistryResult {
  themes: Theme[];
  errors: ThemeLoadError[];
}

async function loadThemeFolder(dir: string, source: Theme['source']): Promise<Theme> {
  const manifestJson: unknown = JSON.parse(
    (await readFile(join(dir, 'manifest.json'), 'utf8')).replace(/^\uFEFF/, ''),
  );
  const parsed = themeManifestSchema.safeParse(manifestJson);
  if (!parsed.success) throw new Error(z.prettifyError(parsed.error));
  const manifest = parsed.data;
  if (!findFont(manifest.font)) {
    throw new Error(`Font "${manifest.font}" is not available: it is neither included nor among your fonts.`);
  }
  const cssPath = join(dir, manifest.stylesheet);
  if ((await stat(cssPath)).size > MAX_STYLESHEET_BYTES) throw new Error('Stylesheet is too large.');
  const stored = await readFile(cssPath, 'utf8');
  const css = upgradeLegacyStylesheet(stored);
  if (css !== stored && source === 'user') await writeFile(cssPath, css).catch(() => undefined);
  // Also themes copied into the folder by hand, or by an older version of the app (ADR 0035).
  const problem = firstStylesheetProblem(css);
  if (problem) throw new Error(`The stylesheet may not use ${problem.detail}.`);
  return { manifest, css, source, dir };
}

async function listFolders(dir: string): Promise<string[]> {
  try {
    const entries = await readdir(dir, { withFileTypes: true });
    // Folders starting with "." are not themes (e.g. an import's staging folder left by a crash).
    return entries.filter((e) => e.isDirectory() && !e.name.startsWith('.')).map((e) => join(dir, e.name));
  } catch {
    return [];
  }
}

export async function loadThemes(builtinDir: string, userDir: string): Promise<ThemeRegistryResult> {
  const themes: Theme[] = [];
  const errors: ThemeLoadError[] = [];
  for (const [dir, source] of [
    [builtinDir, 'builtin'],
    [userDir, 'user'],
  ] as const) {
    for (const folder of await listFolders(dir)) {
      try {
        const theme = await loadThemeFolder(folder, source);
        if (themes.some((t) => t.manifest.id === theme.manifest.id)) {
          errors.push({ folder, message: `A theme with id "${theme.manifest.id}" already exists.` });
          continue;
        }
        themes.push(theme);
      } catch (error) {
        errors.push({ folder, message: describeError(error) });
      }
    }
  }
  return { themes, errors };
}
