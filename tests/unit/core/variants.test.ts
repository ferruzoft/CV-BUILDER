import { describe, expect, it } from 'vitest';
import { uniqueFileNames } from '@core/export/filename';
import type { CvDocument } from '@core/model/schema';
import { parseDocument } from '@core/model/validate';
import { toJsonResume } from '@core/export/json-resume';
import { showItems } from '@core/matching/offer';
import { addLocale, removeLocale } from '@core/model/operations';
import { renderHtml } from '@core/render/html';
import { resolveCv } from '@core/resolver/resolve';
import {
  addVariant,
  addVariantProperty,
  duplicateVariant,
  editVariantProperties,
  findVariant,
  moveVariantSection,
  removeVariant,
  resetVariantProperties,
  setVariantAuthor,
  setVariantItemVisible,
  setVariantKeywords,
  setVariantMetadataText,
  setVariantOmitGenerator,
  setVariantSectionLimit,
  setVariantSectionVisible,
  setVariantTextOverride,
  variantSectionOrder,
} from '@core/variants/operations';
import { inLocale } from '@core/variants/schema';
import { fixtureDocument, loadTheme } from './helpers';

function variant(doc: CvDocument, id = 'general') {
  const v = findVariant(doc, id);
  if (!v) throw new Error(`no variant ${id}`);
  return v;
}

function setVariantName(doc: CvDocument, name: string): CvDocument {
  return { ...doc, variants: doc.variants.map((v) => ({ ...v, name })) };
}

function valid(doc: CvDocument): CvDocument {
  const result = parseDocument(doc);
  if (!result.ok) throw new Error(JSON.stringify(result.issues));
  return doc;
}

describe('variant list', () => {
  it('adds, duplicates (deep copy) and removes variants, never the last one', () => {
    let doc = fixtureDocument();
    const added = addVariant(doc, 'Remote QA Lead');
    expect(added.id).toBe('remote-qa-lead');
    doc = setVariantSectionVisible(added.document, 'remote-qa-lead', 'achievements', false);

    const copy = duplicateVariant(doc, 'remote-qa-lead', 'Remote QA Lead');
    if (typeof copy === 'string') throw new Error(copy);
    expect(copy.id).toBe('remote-qa-lead-2');
    doc = setVariantSectionVisible(copy.document, 'remote-qa-lead-2', 'achievements', true);
    expect(variant(doc, 'remote-qa-lead').sections?.achievements?.visible).toBe(false);
    expect(variant(doc, 'remote-qa-lead-2').sections).toBeUndefined();
    valid(doc);

    let removed = removeVariant(doc, 'remote-qa-lead');
    if (typeof removed === 'string') throw new Error(removed);
    removed = removeVariant(removed, 'remote-qa-lead-2');
    if (typeof removed === 'string') throw new Error(removed);
    expect(removeVariant(removed, 'general')).toBe('lastVariant');
    expect(removeVariant(removed, 'nope')).toBe('notFound');
  });

  it('switches language without touching the stored variant', () => {
    const v = variant(fixtureDocument());
    expect(inLocale(v, 'en')).toBe(v);
    expect(inLocale(v, 'es')).toEqual({ ...v, locale: 'es' });
  });
});

describe('what a variant shows', () => {
  it('hides and shows sections and items, storing only differences from the base data', () => {
    let doc = fixtureDocument();
    doc = setVariantSectionVisible(doc, 'general', 'languages', false);
    doc = setVariantItemVisible(doc, 'general', 'skills', 'hidden-skill', true);
    doc = setVariantItemVisible(doc, 'general', 'skills', 'cypress', false);
    const cv = resolveCv(doc, variant(doc));
    expect(cv.sections.map((s) => s.id)).not.toContain('languages');
    const skills = cv.sections.find((s) => s.id === 'skills')?.items.map((i) => i.id) ?? [];
    expect(skills).toContain('hidden-skill');
    expect(skills).not.toContain('cypress');

    doc = setVariantSectionVisible(doc, 'general', 'languages', true);
    doc = setVariantItemVisible(doc, 'general', 'skills', 'hidden-skill', false);
    doc = setVariantItemVisible(doc, 'general', 'skills', 'cypress', true);
    expect(variant(doc).sections).toBeUndefined();
    // Base data never changes.
    expect(doc.sections).toEqual(fixtureDocument().sections);
  });

  it('reorders sections and limits bullets and old entries', () => {
    let doc = fixtureDocument();
    doc = moveVariantSection(doc, 'general', 'education', -10);
    expect(variant(doc).sectionOrder).toBeUndefined(); // out of range: unchanged
    doc = moveVariantSection(doc, 'general', 'education', -1);
    const order = variantSectionOrder(doc, variant(doc));
    expect(order.indexOf('education')).toBe(
      fixtureDocument().sections.findIndex((s) => s.id === 'education') - 1,
    );
    doc = moveVariantSection(doc, 'general', 'education', 1);
    expect(variant(doc).sectionOrder).toBeUndefined(); // back to the document order

    doc = setVariantSectionLimit(doc, 'general', 'experience', 'maxBullets', 2);
    doc = setVariantSectionLimit(doc, 'general', 'experience', 'hideEndedBefore', 2020);
    const exp = resolveCv(doc, variant(doc)).sections.find((s) => s.id === 'experience');
    expect(Math.max(...(exp?.items.map((i) => i.bullets.length) ?? []))).toBe(2);
    expect(
      exp?.items.every((i) => i.period?.end === null || Number(i.period?.end?.slice(0, 4)) >= 2020),
    ).toBe(true);
    doc = setVariantSectionLimit(doc, 'general', 'experience', 'maxBullets', undefined);
    expect(variant(doc).sections?.experience).toEqual({ hideEndedBefore: 2020 });
  });

  it('replaces a text in one language for this variant only', () => {
    const target = { sectionId: 'summary', itemId: 'summary', fieldId: 'text' };
    let doc = setVariantTextOverride(fixtureDocument(), 'general', target, 'en', 'A summary for this offer.');
    const summary = resolveCv(doc, variant(doc)).sections.find((s) => s.id === 'summary')?.items[0]?.body;
    expect(summary).toBe('A summary for this offer.');
    expect(resolveCv(doc, inLocale(variant(doc), 'es')).sections[0]?.items[0]?.body).not.toBe(summary);
    doc = setVariantTextOverride(doc, 'general', target, 'en', '  ');
    expect(variant(doc).textOverrides).toBeUndefined();
  });
});

describe('variant metadata edits', () => {
  it('sets and resets fields per language', () => {
    let doc = fixtureDocument();
    doc = setVariantMetadataText(doc, 'general', 'title', 'en', '{nombre} – CV');
    doc = setVariantKeywords(doc, 'general', 'en', ['QA', 'Cypress']);
    doc = setVariantAuthor(doc, 'general', 'A. Ejemplo');
    doc = setVariantOmitGenerator(doc, 'general', true);
    const meta = resolveCv(doc, variant(doc)).metadata;
    expect(meta).toMatchObject({
      title: 'Ana Lucía Ejemplo Núñez – CV',
      keywords: ['QA', 'Cypress'],
      author: 'A. Ejemplo',
      generator: '',
    });
    valid(doc);

    doc = setVariantMetadataText(doc, 'general', 'title', 'en', undefined);
    doc = setVariantKeywords(doc, 'general', 'en', undefined);
    doc = setVariantAuthor(doc, 'general', undefined);
    doc = setVariantOmitGenerator(doc, 'general', false);
    expect(variant(doc).metadata).toBeUndefined();
  });

  it('copies the document properties on the first edit, then edits only the variant', () => {
    let doc = addVariantProperty(fixtureDocument(), 'general', 'Disponibilidad', 'Inmediata');
    const props = variant(doc).metadata?.customProperties ?? [];
    expect(props.map((p) => p.key)).toEqual([
      ...fixtureDocument().metadata.customProperties.map((p) => p.key),
      'Disponibilidad',
    ]);
    doc = editVariantProperties(doc, 'general', (list) =>
      list
        .map((p) => (p.key === 'GitHub' ? { ...p, key: 'Code', formats: ['docx' as const] } : p))
        .filter((p) => p.key !== 'Location'),
    );
    const meta = resolveCv(doc, variant(doc)).metadata;
    expect(meta.customProperties.map((p) => [p.key, p.formats.join('+')])).toEqual([
      ['LinkedIn', 'pdf+docx'],
      ['Code', 'docx'],
      ['Disponibilidad', 'pdf+docx'],
    ]);
    expect(doc.metadata.customProperties).toEqual(fixtureDocument().metadata.customProperties);
    valid(doc);
    expect(variant(resetVariantProperties(doc, 'general')).metadata).toBeUndefined();
  });
});

describe('review fixes', () => {
  it('caps the name of a copy at the schema limit, so autosave keeps working', () => {
    const long = setVariantName(fixtureDocument(), 'x'.repeat(80));
    const copy = duplicateVariant(long, 'general', `${'x'.repeat(80)} (copy)`);
    if (typeof copy === 'string') throw new Error(copy);
    expect(variant(copy.document, copy.id).name).toHaveLength(80);
    valid(copy.document);
  });

  it('an item shown explicitly is kept even when it ended before the section limit', () => {
    let doc = setVariantSectionLimit(fixtureDocument(), 'general', 'experience', 'hideEndedBefore', 2200);
    const ids = () =>
      resolveCv(doc, variant(doc))
        .sections.find((s) => s.id === 'experience')
        ?.items.map((i) => i.id) ?? [];
    expect(ids()).toEqual(['northwind-current']); // only the current job
    const old = fixtureDocument().sections.find((s) => s.id === 'experience')?.items[2]?.id ?? '';
    doc = { ...doc, variants: [showItems(variant(doc), [{ sectionId: 'experience', itemId: old }])] };
    expect(ids()).toContain(old);
  });

  it('removing a language moves its variants to the default language', () => {
    const doc = fixtureDocument();
    const withEs = { ...doc, variants: [{ ...variant(doc), locale: 'es' }] };
    const removed = removeLocale(withEs, 'es');
    if (typeof removed === 'string') throw new Error(removed);
    expect(variant(removed).locale).toBe('en');
    const again = addLocale(removed, 'es');
    if (typeof again === 'string') throw new Error(again);
    valid(again);
  });

  it('omitting the generator also applies to HTML and JSON Resume', () => {
    const doc = setVariantOmitGenerator(fixtureDocument(), 'general', true);
    const cv = resolveCv(doc, variant(doc));
    expect(renderHtml(cv, loadTheme('minimal-ats'), { fontFaces: '' })).not.toContain('name="generator"');
    expect(toJsonResume(cv).meta).toEqual({ language: 'en' });
    const plain = resolveCv(fixtureDocument(), variant(fixtureDocument()));
    expect(renderHtml(plain, loadTheme('minimal-ats'), { fontFaces: '' })).toContain(
      '<meta name="generator" content="CV Builder">',
    );
  });
});

describe('file names in a batch', () => {
  it('makes names unique, case-insensitively', () => {
    expect(uniqueFileNames(['CV.pdf', 'cv.pdf', 'CV.pdf', 'CV.docx', 'notes'])).toEqual([
      'CV.pdf',
      'cv (2).pdf',
      'CV (3).pdf',
      'CV.docx',
      'notes',
    ]);
  });
});
