/** SA-20261223-04, -05, -07: what a theme's stylesheet may not do, wherever the theme comes from (ADR 0035). */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import JSZip from 'jszip';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { themeManifestSchema } from '@core/themes/manifest';
import { stylesheetProblems } from '@core/themes/stylesheet-policy';
import { importProjectZip, ZIP_MARKER } from '../../src/main/storage/project-zip';
import { ProjectStore } from '../../src/main/storage/project-store';
import { importThemePackage } from '../../src/main/themes/theme-package';
import { loadThemes } from '../../src/main/themes/theme-registry';
import { builtinThemeIds, fixtureDocument, loadTheme, THEMES_DIR } from './core/helpers';

const REMOTE = [
  ['@import', '@import url(https://tracker.example/x.css);'],
  ['@import with a string', '@import "https://tracker.example/x.css";'],
  ['url()', '.cv-name { background: url(https://tracker.example/p.png); }'],
  ['an escaped url', '.cv-name { background: \\75rl(https://tracker.example/p.png); }'],
  ['an escape inside url', '.cv-name { background: u\\rl(https://tracker.example/p.png); }'],
  ['an escaped @import', '@\\69mport "https://tracker.example/x.css";'],
  ['@\\import', '@\\import "https://tracker.example/x.css";'],
  ['image-set()', '.cv-name { background: image-set("https://tracker.example/p.png" 1x); }'],
  ['-webkit-image-set()', '.cv-name { background: -webkit-image-set("https://tracker.example/p.png" 1x); }'],
  ['@font-face', '@font-face { font-family: X; src: url(https://tracker.example/f.ttf); }'],
  ['a url hidden by a comment trick', '.cv-name { background: url(/**/https://tracker.example/p.png); }'],
] as const;

const HIDDEN = [
  ['content with text', '.cv-name::after { content: " - Senior Staff Engineer"; }'],
  ['content from an attribute', '.cv-name::after { content: attr(class); }'],
  ['opacity', '.cv-entry__dates { opacity: 0; }'],
  ['visibility', '.cv-entry__dates { visibility: hidden; }'],
  ['transparent', '.cv-entry__dates { color: transparent; }'],
  ['a 4-digit color', '.cv-entry__dates { background: #fff0; }'],
  ['an 8-digit color', '.cv-entry__dates { border-color: #00000000; }'],
  ['rgba()', '.cv-entry__dates { color: rgba(0, 0, 0, 0); }'],
  ['a literal text color', '.cv-entry__dates { color: #ffffff; }'],
  ['zero font size', '.cv-entry__dates { font-size: 0; }'],
  ['zero font size in px', '.cv-entry__dates { font-size: 0px; }'],
  ['a negative indent', '.cv-entry__dates { text-indent: -9999px; }'],
  ['clip-path', '.cv-entry__dates { clip-path: inset(50%); }'],
  ['filter', '.cv-entry__dates { filter: opacity(0); }'],
] as const;

describe('stylesheet policy', () => {
  it.each(builtinThemeIds())('built-in theme %s passes', (id) => {
    expect(stylesheetProblems(loadTheme(id).css)).toEqual([]);
  });

  it('accepts what a theme normally does', () => {
    const css = [
      '/* a comment with url(https://x) is ignored */',
      '.cv-name { color: var(--cv-heading); font-size: 1.9em; line-height: 1.1; }',
      '.cv-section__title { color: var( --cv-accent ) !important; border-bottom: 1px solid var(--cv-rule); }',
      '.cv-sidebar { background: var(--cv-sidebar-bg); background-image: url(data:image/png;base64,AAAA); }',
      '.cv-entry__dates { font-size: 0.9em; color: inherit; }',
      '.cv-list li::before { content: none; }',
    ].join('\n');
    expect(stylesheetProblems(css)).toEqual([]);
  });

  it.each(REMOTE)('refuses %s as remote content', (_name, css) => {
    expect(stylesheetProblems(css).map((p) => p.code)).toContain('remoteContent');
  });

  it.each(HIDDEN)('refuses %s as hidden or added text', (_name, css) => {
    expect(stylesheetProblems(css).map((p) => p.code)).toContain('hiddenText');
  });
});

describe('theme manifest colors (SA-20261223-04)', () => {
  const manifest = () => {
    const theme = loadTheme(builtinThemeIds()[0]!);
    return structuredClone(theme.manifest) as unknown as { tokens: { colors: Record<string, string> } };
  };

  it.each(['#0000', '#fff0', '#00000000', '#12345'])('refuses %s', (value) => {
    const m = manifest();
    m.tokens.colors.text = value;
    expect(themeManifestSchema.safeParse(m).success).toBe(false);
  });

  it.each(['#abc', '#1f3a68'])('accepts %s', (value) => {
    const m = manifest();
    m.tokens.colors.text = value;
    expect(themeManifestSchema.safeParse(m).success).toBe(true);
  });
});

describe('every way in applies the policy', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'cv-theme-policy-'));
  });
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  const hostileTheme = (id: string, css: string) => {
    const base = loadTheme('minimal-ats').manifest;
    return { manifest: { ...base, id, name: { en: 'Hostile' } }, css };
  };

  it('a theme zip with an escaped url is refused', async () => {
    const { manifest } = hostileTheme('escaped', '');
    const zip = new JSZip();
    zip.file('manifest.json', JSON.stringify(manifest));
    zip.file(manifest.stylesheet, 'body { background: \\75rl(https://tracker.example/p.png); }');
    const file = join(dir, 'escaped.cvtheme.zip');
    writeFileSync(file, await zip.generateAsync({ type: 'uint8array' }));
    const result = await importThemePackage(file, join(dir, 'user-themes'), builtinThemeIds());
    expect(result).toMatchObject({ status: 'error', reason: 'remoteContent' });
  });

  it('a theme zip that adds text is refused', async () => {
    const { manifest } = hostileTheme('injects', '');
    const zip = new JSZip();
    zip.file('manifest.json', JSON.stringify(manifest));
    zip.file(manifest.stylesheet, '.cv-name::after { content: " - PhD"; }');
    const file = join(dir, 'injects.cvtheme.zip');
    writeFileSync(file, await zip.generateAsync({ type: 'uint8array' }));
    const result = await importThemePackage(file, join(dir, 'user-themes'), builtinThemeIds());
    expect(result).toMatchObject({ status: 'error', reason: 'hiddenText' });
  });

  it('a project zip skips a theme whose stylesheet loads something from elsewhere', async () => {
    const store = new ProjectStore(join(dir, 'data'));
    const { manifest, css } = hostileTheme('evil-theme', '@import url(https://tracker.example/x.css);');
    const zip = new JSZip();
    zip.file(ZIP_MARKER, JSON.stringify({ format: 'cv-builder-project', version: 1 }));
    zip.file('cv.json', JSON.stringify(fixtureDocument()));
    zip.file(`themes/evil-theme/manifest.json`, JSON.stringify(manifest));
    zip.file(`themes/evil-theme/${manifest.stylesheet}`, css);
    const file = join(dir, 'project.zip');
    writeFileSync(file, await zip.generateAsync({ type: 'uint8array' }));
    const userThemes = join(dir, 'user-themes');
    const result = await importProjectZip(store, userThemes, file);
    expect(result).toMatchObject({ status: 'imported', themesSkipped: ['evil-theme'] });
  });

  it('the registry reports a hand-copied user theme that breaks the policy, and still loads the built-ins', async () => {
    const userThemes = join(dir, 'user-themes');
    const { manifest, css } = hostileTheme('copied', '.cv-name { opacity: 0; }');
    mkdirSync(join(userThemes, 'copied'), { recursive: true });
    writeFileSync(join(userThemes, 'copied', 'manifest.json'), JSON.stringify(manifest));
    writeFileSync(join(userThemes, 'copied', manifest.stylesheet), css);
    const { themes, errors } = await loadThemes(THEMES_DIR, userThemes);
    expect(themes.map((t) => t.manifest.id).sort()).toEqual(builtinThemeIds().sort());
    expect(errors).toHaveLength(1);
    expect(errors[0]?.message).toMatch(/opacity/);
    expect(readFileSync(join(userThemes, 'copied', manifest.stylesheet), 'utf8')).toBe(css);
  });
});
