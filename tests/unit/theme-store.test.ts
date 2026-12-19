import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadThemes } from '../../src/main/themes/theme-registry';
import { createUserTheme, isInside, updateUserTheme } from '../../src/main/themes/theme-store';

const BUILTIN = resolve(__dirname, '../../themes');
let userDir: string;

beforeEach(() => {
  userDir = mkdtempSync(join(tmpdir(), 'cv-theme-store-'));
});
afterEach(() => {
  rmSync(userDir, { recursive: true, force: true });
});

describe('user theme store', () => {
  it('saves an edited built-in theme as a new user theme folder, then updates it', async () => {
    const { themes } = await loadThemes(BUILTIN, userDir);
    const base = themes.find((t) => t.manifest.id === 'navy-executive');
    if (!base) throw new Error('missing theme');

    const created = await createUserTheme(
      userDir,
      base,
      { tokens: { colors: { accent: '#880000' } } },
      'Mi Navy rojo',
      ['navy-executive'],
    );
    expect(created.id).toBe('mi-navy-rojo');
    expect(created.name).toEqual({ en: 'Mi Navy rojo', es: 'Mi Navy rojo', pt: 'Mi Navy rojo' });

    const reloaded = await loadThemes(BUILTIN, userDir);
    expect(reloaded.errors).toEqual([]);
    const mine = reloaded.themes.find((t) => t.manifest.id === 'mi-navy-rojo');
    expect(mine?.source).toBe('user');
    expect(mine?.manifest.tokens.colors.accent).toBe('#880000');
    expect(mine?.css).toBe(base.css);

    if (!mine) throw new Error('missing');
    await updateUserTheme(userDir, mine, { font: 'PT Serif' });
    const saved = JSON.parse(readFileSync(join(userDir, 'mi-navy-rojo', 'manifest.json'), 'utf8')) as {
      font: string;
    };
    expect(saved.font).toBe('PT Serif');
  });

  it('never modifies built-in themes', async () => {
    const { themes } = await loadThemes(BUILTIN, userDir);
    const builtin = themes[0];
    if (!builtin) throw new Error('missing');
    await expect(updateUserTheme(userDir, builtin, { font: 'Lato' })).rejects.toThrow(/Only user themes/);
  });

  it('isInside only accepts real children', () => {
    expect(isInside('/a/themes', '/a/themes/x')).toBe(true);
    expect(isInside('/a/themes', '/a/themes')).toBe(false);
    expect(isInside('/a/themes', '/a/themes/../other')).toBe(false);
  });
});
