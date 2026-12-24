/** SA-20261223-04, -05, -07: what a theme's stylesheet may not do, wherever the theme comes from (ADR 0035). */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import JSZip from 'jszip';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { themeManifestSchema } from '@core/themes/manifest';
import { stylesheetProblems, upgradeLegacyStylesheet } from '@core/themes/stylesheet-policy';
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
  // Found in review
  ['a redefined token', '.cv-page { --cv-text: #ffffff; --cv-heading: #fff; }'],
  ['a new custom property', '.cv-name { --cv-ink: #ffffff; } .cv-name { color: var(--cv-ink); }'],
  ['a background token as the text color', '.kw { color: var(--cv-banner-bg); }'],
  ['a text token as the background', '.cv-main { background: var(--cv-text); }'],
  ['a literal background', '.cv-main { background-color: #ffffff; }'],
  ['list markers with text', '.cv-list li { list-style-type: "Kubernetes AWS Python "; }'],
  ['@counter-style', '@counter-style kw { system: cyclic; symbols: "Kubernetes"; }'],
  ['the font shorthand at zero', '.x { font: 0/0 a; }'],
  ['the font shorthand at zero px', '.x { font: bold 0px Arial; }'],
  ['the font shorthand at a point zero', '.x { font: .0px Arial; }'],
  ['a tiny size in the font shorthand', '.x { font: 0.5px Arial; }'],
  ['a tiny size in the font shorthand, in another unit', '.x { font: bold .01cm/1.2 Arial; }'],
  ['a calculated size in the font shorthand', '.x { font: calc(1em - 0.99em) Arial; }'],
  ['a tiny font size', '.x { font-size: 0.01em; }'],
  ['a tiny font size in px', '.x { font-size: 1px; }'],
  ['a tiny font size in another unit', '.x { font-size: 0.01cm; }'],
  ['a calculated font size', '.x { font-size: calc(1em - 0.99em); }'],
  ['a negative exponent', '.x { font-size: 1e-3em !important; }'],
  ['scaleX(0)', '.x { transform: scaleX(0); }'],
  ['scale: 0', '.x { scale: 0; }'],
  ['scale(0.001)', '.x { transform: scale(0.001); }'],
  ['zoom', '.x { zoom: 0.01; }'],
  ['overflow hidden', '.x { width: 0; overflow: hidden; }'],
  ['line-clamp', '.x { -webkit-line-clamp: 1; }'],
] as const;

/** Comment marks where a browser sees no comment: what lies between them would be read by it and not by the policy. */
const FALSE_COMMENTS = [
  ['in strings', '.a { font-family: "/*"; } EVIL .b { font-family: "*/"; }'],
  ['in single quotes', ".a { font-family: '/*'; } EVIL .b { font-family: '*/'; }"],
  ['in an unquoted url', '.a { background: url(data:,/*); } EVIL .b { background: url(data:,*/); }'],
  ['in a url with spaces', '.a { background: URL( data:,/*); } EVIL /* */'],
  ['in a broken url', '.a { background: url(data:"/*); } EVIL /* */'],
  ['after an unfinished string', '.a { font-family: "\n; } /* " */ EVIL /* " */'],
  ['after a quote in an unquoted url', '.a { background: url(data:a"); b: "/*"; } EVIL .b { c: "*/"; }'],
  ['after a separator before url', '.a { b:\u2028url(data:,/*); } EVIL /* */'],
  ['after a null before url', '.a { b:\0url(/*)/*/ } EVIL /* */'],
  ['in a url with a no-break space', '.a { b: url(\u00a0"/*); } EVIL /* " */'],
  ['after a name that ends in url', '.a { b: xurl(/*)/*/ } EVIL /* */'],
  ['after a hash that ends in url', '.a { b: #url(/*)/*/ } EVIL /* */'],
] as const;

describe('stylesheet policy', () => {
  it.each(FALSE_COMMENTS)(
    'a comment mark %s hides nothing from the policy (SA-20261223-27)',
    (_name, css) => {
      const evil = '.cv-name::after { content: "Kubernetes expert"; }';
      expect(stylesheetProblems(css.replace('EVIL', evil))).not.toEqual([]);
    },
  );

  it('still ignores real comments, with quotes in them too', () => {
    expect(stylesheetProblems('/* the theme\'s "opacity: 0" */ .cv-name { font-weight: 700; }')).toEqual([]);
  });

  it.each([
    ['@property', '@property --cv-text { syntax: "<color>"; inherits: false; initial-value: white; }'],
    ['@keyframes', '@keyframes x { from { font-weight: 1; } }'],
    ['@layer', '@layer a { .cv-name { font-weight: 700; } }'],
  ])('refuses %s: only @media, @page and @supports', (_name, css) => {
    expect(stylesheetProblems(css)).not.toEqual([]);
  });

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
      '.cv-header { background: var(--cv-banner-bg); color: var(--cv-banner-text); }',
      '.cv-entry--compact .cv-entry__org { font: italic 700 10pt/1.2 var(--cv-font); font-size: 0.9em; }',
      '.cv-section--languages .cv-inline__item { border-bottom-width: 1.5px; }',
      '.cv-footnote { font-size: var(--cv-size); } .cv-list { font-size: smaller } .cv-x { font-size: 9pt !important; }',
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

describe('themes saved by earlier versions (found in review)', () => {
  /** teal-sidebar's stylesheet as 0.1.0 and 0.1.1 shipped it, and as "Save as new theme" copied it. */
  const legacy = () =>
    loadTheme('teal-sidebar').css.replace(
      /(\.cv-sidebar \.cv-footnote\s*\{\s*color:\s*)var\(--cv-sidebar-text\)/,
      '$1#c6d5d7',
    );

  it('the old built-in declaration is the only problem, and the upgrade removes it', () => {
    expect(legacy()).toContain('#c6d5d7');
    expect(stylesheetProblems(legacy()).map((p) => p.detail)).toEqual([
      'a text color that is not one of the text tokens',
    ]);
    expect(stylesheetProblems(upgradeLegacyStylesheet(legacy()))).toEqual([]);
  });

  it('a user theme saved from teal-sidebar before 0.1.2 still loads, and its file is upgraded once', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'cv-legacy-theme-'));
    try {
      const base = loadTheme('teal-sidebar').manifest;
      const manifest = { ...base, id: 'my-teal', name: { en: 'My teal' } };
      mkdirSync(join(dir, 'my-teal'));
      writeFileSync(join(dir, 'my-teal', 'manifest.json'), JSON.stringify(manifest));
      writeFileSync(join(dir, 'my-teal', manifest.stylesheet), legacy());
      const { themes, errors } = await loadThemes(THEMES_DIR, dir);
      expect(errors).toEqual([]);
      expect(themes.map((t) => t.manifest.id)).toContain('my-teal');
      expect(readFileSync(join(dir, 'my-teal', manifest.stylesheet), 'utf8')).not.toContain('#c6d5d7');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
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

describe('what a stylesheet may cost, and what it may hold (found in review)', () => {
  const MAX = 256 * 1024;

  it.each(['font:', 'list-style:', 'font:{', "list-style: x'", 'color:', 'url(', '/*', '"', '@', 'content:'])(
    'reads a stylesheet full of "%s" quickly',
    (piece) => {
      const css = piece.repeat(Math.floor(MAX / piece.length));
      const started = performance.now();
      stylesheetProblems(css);
      expect(performance.now() - started).toBeLessThan(1000);
    },
  );

  it('refuses a declaration that never ends, and still takes a large data: image', () => {
    expect(stylesheetProblems(`.a { font: ${'x '.repeat(10_001)}; }`)).toMatchObject([
      { code: 'hiddenText' },
    ]);
    const image = `url("data:image/png;base64,${'A'.repeat(100_000)}")`;
    expect(stylesheetProblems(`.cv-header { background: ${image}; }`)).toEqual([]);
    expect(stylesheetProblems(`.cv-header { background: URL(\n ${image.slice(4)}; }`)).toEqual([]);
    // What follows the image is still read.
    expect(stylesheetProblems(`.cv-header { background: ${image}; opacity: 0; }`)).toHaveLength(1);
  });

  it('accepts the @charset line that editors write on their own', () => {
    expect(stylesheetProblems('@charset "utf-8";\n.a { font-weight: 700; }')).toEqual([]);
  });
});
