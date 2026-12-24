import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { describe, expect, it } from 'vitest';
import { readPdfFacts } from '@core/ats/pdf-facts';
import {
  expectedHeadingOrder,
  isStandardHeading,
  normalizeForMatch,
  runAtsChecks,
  type AtsFinding,
  type AtsRuleId,
} from '@core/ats/rules';
import { themeResolveOptions } from '@core/export/formats';
import {
  cvVocabulary,
  extractOfferTerms,
  matchOffer,
  rankVariants,
  showItems,
  variantCoverages,
} from '@core/matching/offer';
import { resolveCv } from '@core/resolver/resolve';
import type { ThemeManifest } from '@core/themes/manifest';
import { defaultVariant, type Variant } from '@core/variants/schema';
import { fixtureDocument, loadTheme } from './helpers';

function check(themeId: string, mutate?: (cv: ReturnType<typeof resolveCv>) => void, theme?: ThemeManifest) {
  const t = loadTheme(themeId);
  const cv = resolveCv(fixtureDocument(), defaultVariant('en', themeId), themeResolveOptions(t));
  mutate?.(cv);
  return { cv, manifest: theme ?? t.manifest };
}

function rule(findings: AtsFinding[], id: AtsRuleId): AtsFinding {
  const f = findings.find((x) => x.rule === id);
  if (!f) throw new Error(`no finding for ${id}`);
  return f;
}

describe('ATS rules', () => {
  it('passes the fixture with theme C, with informational notes only', () => {
    const { cv, manifest } = check('minimal-ats');
    const text = [cv.profile.name, ...expectedHeadingOrder(cv, manifest)].join('\n').toUpperCase();
    const findings = runAtsChecks({ cv, theme: manifest, pdf: { pageCount: 2, fontsEmbedded: true, text } });
    expect(findings.map((f) => f.rule)).toEqual([
      'readingOrder',
      'columns',
      'textInImages',
      'fontsEmbedded',
      'headings',
      'dateFormats',
      'contact',
      'pageCount',
      'links',
      'hiddenText',
      'translations',
    ]);
    // Like the real data it mirrors, "Earlier Experience" mixes "2017-01 – 2018-01" with "2015 – 2016".
    expect(findings.filter((f) => f.severity === 'warning' || f.severity === 'error')).toEqual([
      { rule: 'dateFormats', severity: 'warning', key: 'mixedInSection', details: ['Earlier Experience'] },
    ]);
  });

  it('flags a parser text whose headings come out of order or are missing', () => {
    const { cv, manifest } = check('minimal-ats');
    const titles = expectedHeadingOrder(cv, manifest);
    const swapped = [cv.profile.name, ...titles.slice(1), titles[0]].join(' ');
    expect(
      rule(
        runAtsChecks({ cv, theme: manifest, pdf: { pageCount: 1, fontsEmbedded: true, text: swapped } }),
        'readingOrder',
      ),
    ).toMatchObject({ severity: 'warning', key: 'outOfOrder' });
    expect(
      rule(
        runAtsChecks({
          cv,
          theme: manifest,
          pdf: { pageCount: 1, fontsEmbedded: true, text: titles.join(' ') },
        }),
        'readingOrder',
      ),
    ).toMatchObject({ severity: 'error', key: 'nameMissing' });
  });

  it(
    'takes no more than a moment with a name and a title made to be slow (SA-20261224-35)',
    { timeout: 30_000 },
    () => {
      const long = `${'a'.repeat(50_000)}b${'a'.repeat(50_000)}`;
      const { cv, manifest } = check('minimal-ats', (c) => {
        c.profile.name = long;
        for (const section of c.sections) section.title = long;
      });
      // As the parser reads it: in lines, so the whole name is nowhere, and the start of it is at the start.
      const text = `${long.replace(/.{300}/g, '$&\n')}\n${'a'.repeat(400_000)}`;
      const started = performance.now();
      const findings = runAtsChecks({
        cv,
        theme: manifest,
        pdf: { pageCount: 9, fontsEmbedded: true, text },
      });
      expect(performance.now() - started).toBeLessThan(3000);
      expect(rule(findings, 'readingOrder')).toMatchObject({ severity: 'ok' });
    },
  );

  it('expects the sidebar first in sidebar-left themes and reports columns and rating pictures', () => {
    const { cv, manifest } = check('teal-sidebar');
    const order = expectedHeadingOrder(cv, manifest);
    expect(order.indexOf('Skills')).toBeLessThan(order.indexOf('Professional Experience'));
    const findings = runAtsChecks({ cv, theme: manifest });
    expect(rule(findings, 'columns')).toMatchObject({ severity: 'info', key: 'sidebar' });
    expect(rule(findings, 'textInImages')).toMatchObject({ severity: 'info', key: 'ratings' });
    expect(rule(findings, 'readingOrder')).toMatchObject({ severity: 'info', key: 'unknown' });
  });

  it('warns about non-standard headings, mixed dates in a section, contact, pages, links and fonts', () => {
    const { cv, manifest } = check('minimal-ats', (c) => {
      const exp = c.sections.find((s) => s.role === 'experience');
      if (!exp?.items[0] || !exp.items[1]) throw new Error('fixture changed');
      exp.title = 'My Journey';
      exp.items[0].period = { start: '2020', end: null };
      exp.items[1].period = { start: '2019-02', end: '2020-12' };
      c.profile.phone = '';
      c.profile.links = [{ label: 'web', url: 'example.org/me', display: 'example.org/me', safe: false }];
    });
    const findings = runAtsChecks({ cv, theme: manifest, pdf: { pageCount: 4, fontsEmbedded: false } });
    expect(rule(findings, 'headings')).toMatchObject({ severity: 'warning', details: ['My Journey'] });
    expect(rule(findings, 'dateFormats')).toMatchObject({ severity: 'warning', key: 'mixedInSection' });
    expect(rule(findings, 'contact')).toMatchObject({ severity: 'warning', details: ['phone'] });
    expect(rule(findings, 'pageCount')).toMatchObject({ severity: 'warning', count: 4 });
    expect(rule(findings, 'links')).toMatchObject({ severity: 'warning', details: ['example.org/me'] });
    expect(rule(findings, 'fontsEmbedded')).toMatchObject({ severity: 'error' });
  });

  it('treats text the color of its background as an error (no hidden keyword stuffing)', () => {
    const base = loadTheme('teal-sidebar').manifest;
    const manifest: ThemeManifest = {
      ...base,
      tokens: { ...base.tokens, colors: { ...base.tokens.colors, sidebarText: '#12343c' } },
    };
    const { cv } = check('teal-sidebar');
    expect(rule(runAtsChecks({ cv, theme: manifest }), 'hiddenText')).toMatchObject({
      severity: 'error',
      key: 'hidden',
      details: ['sidebarText'],
    });
  });

  it('recognizes standard headings in three languages', () => {
    for (const t of [
      'Experiência profissional',
      'Formación académica',
      'Core Competencies',
      'Idiomas',
      'Proyectos open source',
    ]) {
      expect(isStandardHeading(t), t).toBe(true);
    }
    expect(isStandardHeading('Cosas que me gustan')).toBe(false);
    expect(normalizeForMatch('  Ação, C# & CI/CD ')).toBe('acao c# ci cd');
  });

  it('reads page count and embedded fonts from a PDF', async () => {
    const doc = await PDFDocument.create();
    doc.addPage().drawText('Hi', { font: await doc.embedFont(StandardFonts.Helvetica) });
    const facts = await readPdfFacts(await doc.save());
    expect(facts.pageCount).toBe(1);
    // Standard 14 fonts are referenced, not embedded.
    expect(facts.fontsEmbedded).toBe(false);
    expect(facts.fonts).toEqual([{ name: 'Helvetica', embedded: false }]);
  });
});

const OFFER = `Senior QA Automation Engineer (remote)
We are looking for a QA engineer with strong experience in Cypress and Python / pytest.
Requirements: CI/CD pipelines, API testing, SQL, COBOL migration projects, Kubernetes.
Nice to have: Kubernetes operators, accessibility testing, ISTQB.`;

describe('job offer matching', () => {
  it('takes an offer with a picture pasted as text: nothing that long is a word (SA-20261224-39)', () => {
    const terms = extractOfferTerms(`SQL and Python. ${'iVBORw0KGgo'.repeat(5000)} SQL, Docker`, [
      'a'.repeat(5000),
    ]);
    expect(terms.map((t) => t.term)).toEqual(['sql', 'python', 'docker']);
  });

  it('extracts technical terms and known vocabulary, without stopwords', () => {
    const terms = extractOfferTerms(OFFER, cvVocabulary(fixtureDocument()));
    const list = terms.map((t) => t.term);
    expect(list).toEqual(expect.arrayContaining(['cypress', 'python pytest', 'sql', 'kubernetes', 'cobol']));
    expect(list).not.toEqual(expect.arrayContaining(['we', 'with', 'looking', 'experience']));
    expect(terms.find((t) => t.term === 'kubernetes')?.display).toBe('Kubernetes');
  });

  it('classifies terms as present, hidden in this variant, or missing', () => {
    const doc = fixtureDocument();
    const m = matchOffer(doc, defaultVariant('en'), OFFER);
    const status = (term: string) => m.terms.find((t) => t.term === term)?.status;
    expect(status('cypress')).toBe('present');
    expect(status('kubernetes')).toBe('missing');
    expect(status('cobol')).toBe('hidden');
    expect(m.terms.find((t) => t.term === 'cobol')?.items).toEqual([
      { sectionId: 'skills', itemId: 'hidden-skill', label: 'COBOL' },
    ]);
    expect(m.coverage).toBeGreaterThan(0.3);
    expect(m.coverage).toBeLessThan(1);
  });

  it('only ever proposes showing items, and ranks variants by coverage', () => {
    const doc = fixtureDocument();
    const general = defaultVariant('en');
    const withCobol: Variant = {
      ...showItems(general, [{ sectionId: 'skills', itemId: 'hidden-skill' }]),
      id: 'cobol',
      name: 'COBOL',
    };
    expect(withCobol.sections?.skills).toEqual({ visible: true, items: { 'hidden-skill': true } });
    expect(matchOffer(doc, withCobol, OFFER).terms.find((t) => t.term === 'cobol')?.status).toBe('present');
    doc.variants = [general, withCobol];
    expect(rankVariants([...variantCoverages(doc, OFFER)]).map((r) => r.variantId)).toEqual([
      'cobol',
      'general',
    ]);
    // The base data is untouched.
    expect(
      doc.sections.find((s) => s.id === 'skills')?.items.find((i) => i.id === 'hidden-skill')?.visible,
    ).toBe(false);
  });

  it('copes with an empty offer', () => {
    expect(matchOffer(fixtureDocument(), defaultVariant('en'), '  ')).toEqual({ terms: [], coverage: 0 });
  });
});
