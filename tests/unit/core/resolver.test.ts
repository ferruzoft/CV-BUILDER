import { describe, expect, it } from 'vitest';
import { addLocale, setSectionTitle } from '@core/model/operations';
import { expandPlaceholders, metadataWarnings, propertiesFor } from '@core/metadata/propose';
import { resolveCv } from '@core/resolver/resolve';
import type { ResolvedCv } from '@core/resolver/types';
import { defaultVariant, type Variant } from '@core/variants/schema';
import { fixtureDocument } from './helpers';

const variant = (locale: string, extra: Partial<Variant> = {}): Variant => ({
  ...defaultVariant(locale),
  ...extra,
});
const sec = (cv: ResolvedCv, id: string) => cv.sections.find((s) => s.id === id);

describe('resolveCv: content per language', () => {
  it('resolves the profile, splitting the headline and cleaning link display', () => {
    const cv = resolveCv(fixtureDocument(), variant('en'));
    expect(cv.profile.name).toBe('Ana Lucía Ejemplo Núñez');
    expect(cv.profile.headlineParts).toEqual(['Senior QA Engineer', 'Test Automation (QA)']);
    expect(cv.profile.links.map((l) => l.display)).toEqual([
      'example.com/in/ana-ejemplo',
      'example.org/ana-ejemplo',
    ]);
    expect(cv.profile.links.every((l) => l.safe)).toBe(true);
  });

  it('translates texts and formats dates for each language', () => {
    const en = resolveCv(fixtureDocument(), variant('en'));
    const es = resolveCv(fixtureDocument(), variant('es'));
    const current = (cv: ResolvedCv) => sec(cv, 'experience')?.items[0];
    expect(current(en)?.dates).toBe('Mar 2024 – Present');
    expect(current(es)?.dates).toBe('mar 2024 – actualidad');
    expect(current(es)?.location).toBe('Remoto, Perú');
    expect(sec(es, 'education')?.items[0]?.dates).toBe('2013 – 2018');
    expect(es.missingTranslations).toEqual([]);
  });

  it('orders entries by date and hides invisible items', () => {
    const cv = resolveCv(fixtureDocument(), variant('en'));
    expect(sec(cv, 'experience')?.items.map((i) => i.id)).toEqual([
      'northwind-current',
      'contoso-retail',
      'fabrikam-freelance',
      'tailspin-long',
      'same-end-tie',
      'adventure-short',
    ]);
    expect(sec(cv, 'skills')?.items.some((i) => i.id === 'hidden-skill')).toBe(false);
  });

  it('exposes role accessors (organization, title, bullets, tags, rating with level)', () => {
    const cv = resolveCv(fixtureDocument(), variant('es'));
    const job = sec(cv, 'experience')?.items[0];
    expect(job?.organization).toBe('Northwind Logistics');
    expect(job?.title).toBe('Senior QA Engineer');
    expect(job?.bullets).toHaveLength(6);
    expect(job?.tags).toEqual([
      { label: 'Stack', values: ['Cypress', 'Python', 'pytest', 'GitLab CI', 'GCP'] },
    ]);
    const skill = sec(cv, 'skills')?.items.find((i) => i.id === 'regression-strategy');
    expect(skill?.rating).toEqual({ value: 4.5, max: 5, levelId: 'advanced', levelLabel: 'Avanzado' });
    expect(sec(cv, 'languages')?.items[0]?.level).toBe('nativo');
  });

  it('keeps short titles and raw dates for structured exports', () => {
    const cv = resolveCv(fixtureDocument(), variant('en'));
    const certs = sec(cv, 'certifications');
    expect(certs?.items[0]?.shortTitle).toBe('Data Quality Engineering (in progress)');
    expect(certs?.items.find((i) => i.id === 'no-short-title')?.shortTitle).toBe('');
    expect(sec(cv, 'experience')?.items[0]?.period).toEqual({ start: '2024-03', end: null });
  });

  it('falls back to the default language and reports what was missing', () => {
    const doc = addLocale(fixtureDocument(), 'fr');
    if (typeof doc === 'string') throw new Error(doc);
    const cv = resolveCv(doc, variant('fr'));
    expect(cv.profile.headline).toBe('Senior QA Engineer · Test Automation (QA)');
    expect(cv.missingTranslations.length).toBeGreaterThan(20);
    expect(cv.missingTranslations[0]).toEqual({ where: 'profile › headline', fallback: 'en' });
  });
});

describe('resolveCv: variant overrides (data never modified)', () => {
  it('hides sections and individual items', () => {
    const doc = fixtureDocument();
    const before = structuredClone(doc);
    const cv = resolveCv(
      doc,
      variant('en', {
        sections: {
          achievements: { visible: false },
          certifications: { items: { 'no-short-title': false } },
        },
      }),
    );
    expect(sec(cv, 'achievements')).toBeUndefined();
    expect(sec(cv, 'certifications')?.items.map((i) => i.id)).not.toContain('no-short-title');
    expect(doc).toEqual(before);
  });

  it('limits bullets per entry and hides entries that ended before a year (current kept)', () => {
    const cv = resolveCv(
      fixtureDocument(),
      variant('en', { sections: { experience: { maxBullets: 2, hideEndedBefore: 2021 } } }),
    );
    const exp = sec(cv, 'experience');
    expect(exp?.items.map((i) => i.id)).toEqual([
      'northwind-current',
      'contoso-retail',
      'fabrikam-freelance',
    ]);
    expect(exp?.items[0]?.bullets).toHaveLength(2);
  });

  it('applies text overrides and a custom section order', () => {
    const cv = resolveCv(
      fixtureDocument(),
      variant('es', {
        sectionOrder: ['experience', 'summary'],
        textOverrides: [
          {
            sectionId: 'summary',
            itemId: 'summary',
            fieldId: 'text',
            value: { es: 'Resumen para esta vacante.' },
          },
        ],
      }),
    );
    expect(cv.sections.slice(0, 3).map((s) => s.id)).toEqual(['experience', 'summary', 'skills']);
    expect(sec(cv, 'summary')?.items[0]?.body).toBe('Resumen para esta vacante.');
  });

  it('the variant rating style wins over the theme default', () => {
    expect(resolveCv(fixtureDocument(), variant('en'), { themeRatingStyle: 'text' }).ratingStyle).toBe(
      'text',
    );
    expect(
      resolveCv(fixtureDocument(), variant('en', { ratingStyle: 'bars' }), { themeRatingStyle: 'text' })
        .ratingStyle,
    ).toBe('bars');
  });
});

describe('resolveCv: theme heading aliases', () => {
  const aliases = { skills: { en: 'Core Competencies', es: 'Competencias clave' } };

  it('replaces the default title only', () => {
    const cv = resolveCv(fixtureDocument(), variant('en'), { titleAliases: aliases });
    expect(sec(cv, 'skills')?.title).toBe('Core Competencies');
    expect(sec(cv, 'experience')?.title).toBe('Professional Experience');
  });

  it('never overrides a title the user changed', () => {
    const doc = setSectionTitle(fixtureDocument(), 'skills', 'en', 'Toolbox');
    const cv = resolveCv(doc, variant('en'), { titleAliases: aliases });
    expect(sec(cv, 'skills')?.title).toBe('Toolbox');
  });
});

describe('resolveCv: metadata proposal', () => {
  it('uses the document metadata in the variant language', () => {
    const m = resolveCv(fixtureDocument(), variant('pt')).metadata;
    expect(m.title).toBe('Ana Lucía Ejemplo Núñez – Senior QA Engineer | Automação de testes – CV');
    expect(m.author).toBe('Ana Lucía Ejemplo Núñez');
    expect(m.keywords).toContain('testes de API');
    expect(m.language).toBe('pt');
    expect(m.customProperties).toContainEqual({
      key: 'Location',
      value: 'Cusco, Peru',
      formats: ['pdf', 'docx'],
    });
  });

  it('derives a title and description when the document has none', () => {
    const doc = fixtureDocument();
    doc.metadata.title = {};
    doc.metadata.description = {};
    const m = resolveCv(doc, variant('en')).metadata;
    expect(m.title).toBe('Ana Lucía Ejemplo Núñez – Senior QA Engineer · Test Automation (QA) – CV');
    expect(m.description).toMatch(/^QA engineer with 9\+ years/);
  });
});

describe('variant metadata (overrides, placeholders, warnings)', () => {
  const now = new Date(2027, 2, 5, 10, 0);

  it('replaces fields per language with placeholders expanded, and falls back to the proposal', () => {
    const v: Variant = {
      ...variant('es'),
      targetRole: { es: 'Líder de QA', en: 'QA Lead' },
      metadata: {
        title: { es: '{nombre} – {puesto_objetivo} – CV ({idioma}, {fecha})' },
        author: '{nombre}',
        keywords: { es: ['{puesto_objetivo}', 'Playwright', ' '] },
        category: { en: 'Resume' },
        customProperties: [
          { id: 'p1', key: 'Puesto objetivo', value: { es: '{puesto_objetivo}' }, formats: ['docx'] },
        ],
        omitGenerator: true,
      },
    };
    const m = resolveCv(fixtureDocument(), v, { now }).metadata;
    expect(m.title).toBe('Ana Lucía Ejemplo Núñez – Líder de QA – CV (es, 2027-03-05)');
    expect(m.author).toBe('Ana Lucía Ejemplo Núñez');
    expect(m.keywords).toEqual(['Líder de QA', 'Playwright']);
    expect(m.category).toBe('Currículum vítae'); // only English was overridden
    expect(m.subject).toBe(resolveCv(fixtureDocument(), variant('es')).metadata.subject);
    expect(m.generator).toBe('');
    expect(m.customProperties).toEqual([{ key: 'Puesto objetivo', value: 'Líder de QA', formats: ['docx'] }]);
    expect(propertiesFor(m, 'pdf')).toEqual([]);
  });

  it('keeps unknown placeholders visible and expands English aliases', () => {
    const ctx = { name: 'Ana', headline: 'QA', targetRole: '', locale: 'en', date: '2027-03-05' };
    expect(expandPlaceholders('{name} {foo} {puesto_objetivo}  CV', ctx)).toBe('Ana {foo} CV');
  });

  it('flags empty, too long and duplicate fields', () => {
    const m = resolveCv(fixtureDocument(), variant('en')).metadata;
    expect(metadataWarnings(m)).toEqual([]);
    const bad = {
      ...m,
      title: 'x'.repeat(200),
      author: ' ',
      keywords: [],
      customProperties: [
        { key: 'A', value: '1', formats: ['pdf' as const] },
        { key: 'a', value: '2', formats: ['pdf' as const] },
      ],
    };
    expect(metadataWarnings(bad)).toEqual([
      { field: 'title', kind: 'tooLong', limit: 120 },
      { field: 'author', kind: 'empty' },
      { field: 'keywords', kind: 'empty' },
      { field: 'custom:a', kind: 'duplicateKey' },
    ]);
  });
});
