import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadThemes } from '../../src/main/themes/theme-registry';

const BUILTIN = resolve(__dirname, '../../themes');
let userDir: string;

beforeEach(() => {
  userDir = mkdtempSync(join(tmpdir(), 'cv-themes-'));
});

afterEach(() => {
  rmSync(userDir, { recursive: true, force: true });
});

describe('loadThemes', () => {
  it('loads the built-in themes', async () => {
    const { themes, errors } = await loadThemes(BUILTIN, userDir);
    expect(errors).toEqual([]);
    expect(themes.map((t) => t.manifest.id)).toContain('minimal-ats');
    expect(themes.every((t) => t.source === 'builtin')).toBe(true);
  });

  it('adds a theme copied into the user folder, without recompiling anything', async () => {
    cpSync(join(BUILTIN, 'minimal-ats'), join(userDir, 'my-theme'), { recursive: true });
    const manifestPath = join(userDir, 'my-theme', 'manifest.json');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<string, unknown>;
    writeFileSync(manifestPath, JSON.stringify({ ...manifest, id: 'my-theme' }));
    const { themes } = await loadThemes(BUILTIN, userDir);
    expect(themes.find((t) => t.manifest.id === 'my-theme')?.source).toBe('user');
  });

  it('reports invalid folders and duplicate ids instead of failing', async () => {
    mkdirSync(join(userDir, 'broken'));
    writeFileSync(join(userDir, 'broken', 'manifest.json'), '{"schemaVersion": 1, "id": "Bad Id"}');
    cpSync(join(BUILTIN, 'minimal-ats'), join(userDir, 'copy'), { recursive: true });
    const { themes, errors } = await loadThemes(BUILTIN, userDir);
    expect(themes.filter((t) => t.manifest.id === 'minimal-ats')).toHaveLength(1);
    expect(errors.map((e) => e.folder)).toEqual([join(userDir, 'broken'), join(userDir, 'copy')]);
    expect(errors[1]?.message).toMatch(/already exists/);
  });

  it('rejects themes whose font is neither bundled nor one of the user fonts', async () => {
    cpSync(join(BUILTIN, 'minimal-ats'), join(userDir, 'font'), { recursive: true });
    const manifestPath = join(userDir, 'font', 'manifest.json');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<string, unknown>;
    writeFileSync(manifestPath, JSON.stringify({ ...manifest, id: 'font-theme', font: 'Comic Sans MS' }));
    const { errors } = await loadThemes(BUILTIN, userDir);
    expect(errors[0]?.message).toMatch(/not available/);
  });
});
