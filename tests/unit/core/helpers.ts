import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { themeManifestSchema, type Theme } from '@core/themes/manifest';
import fixture from '../../../fixtures/cv-fixture.json';
import { migrateToCurrent } from '@core/migrations';
import type { CvDocument, Section } from '@core/model/schema';

/** The fictitious fixture migrated to the current schema (fresh copy on every call). */
export function fixtureDocument(): CvDocument {
  const result = migrateToCurrent(structuredClone(fixture));
  if (!result.ok) throw new Error(`Fixture failed to migrate: ${result.message}`);
  return result.document;
}

export function rawFixture(): Record<string, unknown> {
  return structuredClone(fixture);
}

export function section(doc: CvDocument, id: string): Section {
  const found = doc.sections.find((s) => s.id === id);
  if (!found) throw new Error(`No section ${id}`);
  return found;
}

// ---------------------------------------------------------------- Phase 2 helpers
export const THEMES_DIR = resolve(__dirname, '../../../themes');

export function builtinThemeIds(): string[] {
  return readdirSync(THEMES_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);
}

/** Loads a built-in theme folder exactly as the app does (manifest validated by the schema). */
export function loadTheme(id: string): Theme {
  const dir = join(THEMES_DIR, id);
  const manifest = themeManifestSchema.parse(JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')));
  return { manifest, css: readFileSync(join(dir, manifest.stylesheet), 'utf8'), source: 'builtin' };
}
