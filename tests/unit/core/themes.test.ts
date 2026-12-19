import { describe, expect, it } from 'vitest';
import { themeResolveOptions } from '@core/export/formats';
import { renderHtml } from '@core/render/html';
import { resolveCv } from '@core/resolver/resolve';
import { contrastRatio, parseHex, themeContrastIssues } from '@core/themes/contrast';
import { applyThemePatch } from '@core/themes/manifest';
import { defaultVariant } from '@core/variants/schema';
import { fixtureDocument, loadTheme } from './helpers';

function render(themeId: string, locale = 'en') {
  const theme = loadTheme(themeId);
  const cv = resolveCv(
    fixtureDocument(),
    { ...defaultVariant(locale, themeId), pageSize: 'Letter' },
    themeResolveOptions(theme),
  );
  return renderHtml(cv, theme, { fontFaces: '' });
}

function between(html: string, start: string, end: string): string {
  const a = html.indexOf(start);
  return html.slice(a, html.indexOf(end, a));
}

describe('contrast (WCAG)', () => {
  it('computes known ratios', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
    expect(parseHex('#abc')).toEqual([170, 187, 204]);
    expect(parseHex('nope')).toBeNull();
  });

  it.each(['minimal-ats', 'navy-executive', 'teal-sidebar'])(
    'built-in theme %s has no contrast problems',
    (id) => {
      expect(themeContrastIssues(loadTheme(id).manifest)).toEqual([]);
    },
  );

  it('flags text that is invisible on its background (never allowed: hidden keyword stuffing)', () => {
    const m = applyThemePatch(loadTheme('teal-sidebar').manifest, {
      tokens: { colors: { sidebarText: '#12343c', muted: '#bbbbbb' } },
    });
    const issues = themeContrastIssues(m);
    expect(issues).toContainEqual(expect.objectContaining({ foreground: 'sidebarText', severity: 'hidden' }));
    expect(issues).toContainEqual(expect.objectContaining({ foreground: 'muted', severity: 'low' }));
  });
});

describe('applyThemePatch', () => {
  const base = loadTheme('navy-executive').manifest;

  it('merges colors and margins key by key and keeps the rest', () => {
    const m = applyThemePatch(base, {
      font: 'Lato',
      tokens: { colors: { accent: '#aa0000' }, margins: { top: 20 } },
    });
    expect(m.font).toBe('Lato');
    expect(m.tokens.colors.accent).toBe('#aa0000');
    expect(m.tokens.colors.heading).toBe(base.tokens.colors.heading);
    expect(m.tokens.margins).toEqual({ ...base.tokens.margins, top: 20 });
  });

  it('never produces an invalid theme', () => {
    expect(() => applyThemePatch(base, { tokens: { fontSize: 40 } })).toThrow();
    expect(() => applyThemePatch(base, { tokens: { margins: { left: -1 } } })).toThrow();
  });
});

describe('theme A · Navy Executive', () => {
  const html = render('navy-executive');

  it('uses the banner layout, star ratings and the two-column skills grid', () => {
    expect(html).toContain('cv-layout--banner-header');
    expect(html).toContain('<ul class="cv-grid">');
    expect(between(html, '<section class="cv-section cv-section--skills', '</section>')).toContain(
      '<svg class="cv-stars"',
    );
    expect(html).toContain('>Technical Skills</h2>');
  });

  it('shows languages inline with stars and a plain space separator', () => {
    const langs = between(html, '<section class="cv-section cv-section--languages', '</section>');
    expect(langs).toContain('aria-label="5 of 5"');
    expect(langs).toContain('<span class="cv-sep" aria-hidden="true"> </span>');
  });
});

describe('theme B · Teal Sidebar', () => {
  const html = render('teal-sidebar');
  const aside = between(html, '<aside class="cv-sidebar">', '</aside>');
  const main = between(html, '<main class="cv-main">', '</main>');

  it('puts header, contact, skills, languages and certifications in the sidebar', () => {
    expect(aside).toContain('<h1 class="cv-name">');
    expect(aside).toContain('cv-section--contact');
    expect(aside).toContain('<ul class="cv-contact-list">');
    for (const role of ['skills', 'languages', 'certifications'])
      expect(aside).toContain(`cv-section--${role} `);
    for (const role of ['summary', 'experience', 'earlierExperience', 'education', 'achievements']) {
      expect(main).toContain(`cv-section--${role} `);
    }
  });

  it('splits the headline and uses short certification titles (full title when missing)', () => {
    expect(aside).toContain('cv-headline__part--1">Senior QA Engineer</span>');
    expect(aside).toContain('<li>Data Quality Engineering (in progress)</li>');
    expect(aside).toContain('<li>Exploratory Testing in Practice (2022)</li>');
    expect(aside).toContain('>Certifications</h2>');
  });

  it('localizes the contact title', () => {
    expect(render('teal-sidebar', 'es')).toContain('>Contacto</h2>');
  });
});
