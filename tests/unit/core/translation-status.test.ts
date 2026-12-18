import { describe, expect, it } from 'vitest';
import { gapsPerLocale, missingLocalesForValue, translationGaps } from '@core/i18n/translation-status';
import { addLocale, setItemValue, setProfileText } from '@core/model/operations';
import { field } from '@core/model/presets';
import type { CvDocument } from '@core/model/schema';
import { fixtureDocument } from './helpers';

function withFrench(): CvDocument {
  const doc = addLocale(fixtureDocument(), 'fr');
  if (typeof doc === 'string') throw new Error(doc);
  return doc;
}

describe('translationGaps', () => {
  it('the fixture is fully translated in en/es/pt', () => {
    expect(translationGaps(fixtureDocument())).toEqual([]);
  });

  it('reports a text missing in one locale, with the default locale as source', () => {
    const doc = setProfileText(fixtureDocument(), 'headline', 'pt', '');
    expect(translationGaps(doc)).toEqual([
      { target: { area: 'profile', key: 'headline' }, missing: ['pt'], sourceLocale: 'en' },
    ]);
  });

  it('a new locale makes every non-empty translatable value pending', () => {
    const gaps = translationGaps(withFrench());
    expect(gaps.length).toBeGreaterThan(50);
    expect(gaps.every((g) => g.missing.includes('fr'))).toBe(true);
    // Each bullet is reported separately.
    expect(gaps).toContainEqual(
      expect.objectContaining({
        target: {
          area: 'item',
          sectionId: 'experience',
          itemId: 'northwind-current',
          fieldId: 'bullets',
          index: 0,
        },
      }),
    );
    // Language-neutral values (stack tags, URLs, dates) are not translatable.
    expect(gaps.some((g) => g.target.area === 'item' && g.target.fieldId === 'stack')).toBe(false);
  });

  it('counts gaps per locale', () => {
    const counts = gapsPerLocale(translationGaps(withFrench()), ['en', 'es', 'pt', 'fr']);
    expect(counts.en).toBe(0);
    expect(counts.fr).toBeGreaterThan(50);
  });

  it('values empty in every locale are not reported', () => {
    const doc = setItemValue(fixtureDocument(), 'experience', 'contoso-retail', 'location', {});
    expect(translationGaps(doc)).toEqual([]);
  });
});

describe('missingLocalesForValue (per-field badge)', () => {
  const locales = ['en', 'es', 'pt'];

  it('reports locales missing in any bullet of a list', () => {
    const bullets = field({ id: 'b', label: {}, type: 'list', translatable: true });
    expect(missingLocalesForValue(bullets, [{ en: 'a', es: 'a', pt: 'a' }, { en: 'b' }], locales)).toEqual([
      'es',
      'pt',
    ]);
  });

  it('ignores non-translatable and empty values', () => {
    expect(missingLocalesForValue(field({ id: 'x', label: {}, type: 'url' }), 'https://x', locales)).toEqual(
      [],
    );
    expect(
      missingLocalesForValue(field({ id: 'x', label: {}, type: 'text', translatable: true }), {}, locales),
    ).toEqual([]);
  });
});
