import { describe, expect, it } from 'vitest';
import { setProfileField } from '@core/model/operations';
import { BASE_CSS } from '@core/render/base-css';
import { renderHtml, STANDALONE_HTML_CSP } from '@core/render/html';
import { ratingMarkup } from '@core/render/rating-graphics';
import { resolveCv } from '@core/resolver/resolve';
import { themeManifestSchema } from '@core/themes/manifest';
import { defaultVariant } from '@core/variants/schema';
import { builtinThemeIds, fixtureDocument, loadTheme } from './helpers';

const themeC = loadTheme('minimal-ats');

/** The markup of one rendered section (the theme CSS in <head> also mentions the class names). */
function sectionHtml(out: string, role: string): string {
  const start = out.indexOf(`<section class="cv-section cv-section--${role} `);
  return out.slice(start, out.indexOf('</section>', start));
}

function html(locale = 'en', doc = fixtureDocument()) {
  const cv = resolveCv(
    doc,
    { ...defaultVariant(locale), pageSize: 'Letter' },
    {
      themeRatingStyle: themeC.manifest.ratingStyle,
      titleAliases: Object.fromEntries(
        Object.entries(themeC.manifest.sections).flatMap(([role, s]) =>
          s.titleAlias ? [[role, s.titleAlias]] : [],
        ),
      ),
    },
  );
  return renderHtml(cv, themeC, { fontFaces: '' });
}

describe('reading order safety (ATS)', () => {
  // Positioned boxes are painted after normal flow, so their text ends up out of order in the PDF.
  const positioned = /position\s*:\s*(absolute|relative|fixed|sticky)/i;

  it('the base CSS never positions boxes', () => {
    expect(BASE_CSS).not.toMatch(positioned);
  });

  it.each(builtinThemeIds())('theme %s never positions boxes', (id) => {
    expect(loadTheme(id).css).not.toMatch(positioned);
  });
});

describe('built-in themes', () => {
  it.each(builtinThemeIds())('%s has a valid manifest and stylesheet', (id) => {
    const theme = loadTheme(id);
    expect(themeManifestSchema.safeParse(theme.manifest).success).toBe(true);
    expect(theme.css.length).toBeGreaterThan(100);
  });
});

describe('renderHtml (theme C · Minimal ATS)', () => {
  it('writes a CSP into standalone files only, so a theme cannot make them fetch anything', () => {
    const cv = resolveCv(fixtureDocument(), defaultVariant('en'), {});
    const standalone = renderHtml(cv, themeC, { fontFaces: '', csp: STANDALONE_HTML_CSP });
    const meta = /<meta http-equiv="Content-Security-Policy" content="([^"]*)">/.exec(standalone);
    // Attribute values are HTML-escaped; the browser reads the decoded policy.
    expect(meta?.[1]?.replace(/&#39;/g, "'")).toBe(STANDALONE_HTML_CSP);
    expect(standalone.indexOf('Content-Security-Policy')).toBeLessThan(standalone.indexOf('<style>'));
    expect(STANDALONE_HTML_CSP).toContain("default-src 'none'");
    expect(renderHtml(cv, themeC, { fontFaces: '' })).not.toContain('Content-Security-Policy');
  });

  it('produces a complete document with language, title and metadata', () => {
    const out = html('es');
    expect(out.startsWith('<!doctype html><html lang="es">')).toBe(true);
    expect(out).toContain(
      '<title>Ana Lucía Ejemplo Núñez – Senior QA Engineer | Automatización de pruebas – CV</title>',
    );
    expect(out).toContain('<meta name="keywords" content="Senior QA, Automatización de pruebas,');
    expect(out).toContain('@page{size:Letter;margin:15mm 19mm 15mm 19mm;}');
  });

  it('uses semantic structure: one h1, a header and h2 per section', () => {
    const out = html();
    expect(out.match(/<h1 /g)).toHaveLength(1);
    expect(out).toContain('<header class="cv-header">');
    expect(out.match(/<h2 /g)?.length).toBe(8);
  });

  it('renders skills as text levels with the theme heading (no graphics)', () => {
    const out = html();
    expect(out).toContain('>Core Competencies</h2>');
    expect(out).toContain('<strong class="cv-levels__label">Expert:</strong> Cypress · Python / pytest</p>');
    expect(out).toContain(
      '<strong class="cv-levels__label">Advanced:</strong> Regression Strategy · API Testing (REST) · SQL</p>',
    );
    expect(out).not.toContain('<svg class="cv-stars"');
  });

  it('renders languages inline, education without location, certifications as bullets', () => {
    const out = html();
    expect(out).toContain('Spanish (native)');
    expect(out).toMatch(
      /Spanish \(native\)<\/span><\/span><span class="cv-sep" aria-hidden="true"> • <\/span>/,
    );
    expect(sectionHtml(out, 'languages')).not.toContain('cv-rating');
    const education = sectionHtml(out, 'education');
    expect(education).toContain('Universidad Ficticia del Sur');
    expect(education).not.toContain('Arequipa');
    expect(out).toContain('<li>Exploratory Testing in Practice (2022)</li>');
  });

  it('renders earlier experience compactly: org – role, then text without bullets', () => {
    const out = html();
    const earlier = sectionHtml(out, 'earlierExperience');
    expect(earlier).toContain('<span class="cv-entry__title-inline"> – QA Intern</span>');
    expect(earlier).not.toContain('<li>');
  });

  it('escapes user text everywhere', () => {
    const doc = setProfileField(fixtureDocument(), 'name', '<script>alert("x")</script> & Co');
    const out = html('en', doc);
    expect(out).not.toContain('<script>alert');
    expect(out).toContain('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; Co');
  });

  it('only links https/mailto URLs', () => {
    const doc = setProfileField(fixtureDocument(), 'links', [
      { id: 'bad', label: 'Bad', url: 'javascript:alert(1)' },
      { id: 'http', label: 'Http', url: 'http://example.com/x' },
      { id: 'ok', label: 'Ok', url: 'https://example.com/ok' },
    ]);
    const out = html('en', doc);
    expect(out).not.toContain('href="javascript:');
    expect(out).not.toContain('href="http://example.com/x"');
    expect(out).toContain('href="https://example.com/ok"');
    expect(out).toContain('href="mailto:ana.ejemplo@example.com"');
  });

  it('neutralizes a theme stylesheet that tries to close <style>', () => {
    const cv = resolveCv(fixtureDocument(), defaultVariant('en'));
    const out = renderHtml(cv, { ...themeC, css: 'a{}</style><script>x()</script>' }, { fontFaces: '' });
    expect(out).not.toContain('</style><script>');
  });
});

describe('ratingMarkup', () => {
  const rating = { value: 4.5, max: 5, levelId: 'advanced', levelLabel: 'Advanced' };

  it('draws stars as SVG with an accessible label and no text glyphs', () => {
    const out = ratingMarkup(rating, 'stars', 'en');
    expect(out).toContain('aria-label="4.5 of 5"');
    expect(out).toContain('url(#cv-half)');
    expect(out).not.toMatch(/[★☆]/);
    expect(ratingMarkup(rating, 'stars', 'es')).toContain('aria-label="4,5 de 5"');
  });

  it('supports dots, bars, text and hidden', () => {
    expect(ratingMarkup(rating, 'dots', 'en')).toContain('<circle');
    expect(ratingMarkup(rating, 'bars', 'en')).toContain('width="90"');
    expect(ratingMarkup(rating, 'text', 'en')).toBe(
      '<span class="cv-rating cv-rating--text">Advanced</span>',
    );
    expect(ratingMarkup(rating, 'hidden', 'en')).toBe('');
  });
});
