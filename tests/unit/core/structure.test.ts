import { describe, expect, it } from 'vitest';
import { addItem, setItemValue } from '@core/model/operations';
import type { CvDocument, Section } from '@core/model/schema';
import {
  addStandardSection,
  addField,
  addSection,
  changeFieldType,
  changeSectionType,
  duplicateField,
  duplicateSection,
  fieldsShownByType,
  moveFieldTo,
  moveItemTo,
  moveSectionTo,
  planFieldTranslatable,
  planFieldTypeChange,
  planRemoveField,
  planRemoveSection,
  planSectionTypeChange,
  removeField,
  removeSection,
  setFieldTranslatable,
  updateField,
} from '@core/model/structure';
import { parseDocument } from '@core/model/validate';
import { renderHtml } from '@core/render/html';
import { resolveCv } from '@core/resolver/resolve';
import { addVariant, setVariantSectionVisible, setVariantTextOverride } from '@core/variants/operations';
import { defaultVariant } from '@core/variants/schema';
import { fixtureDocument, loadTheme } from './helpers';

function valid(doc: CvDocument): CvDocument {
  const result = parseDocument(doc);
  if (!result.ok) throw new Error(JSON.stringify(result.issues.slice(0, 3)));
  return doc;
}

function section(doc: CvDocument, id: string): Section {
  const s = doc.sections.find((x) => x.id === id);
  if (!s) throw new Error(`no section ${id}`);
  return s;
}

describe('sections from the UI', () => {
  it('creates a custom section with its own fields, translated, shown in one variant only (MVP criterion)', () => {
    let doc = fixtureDocument();
    const created = addSection(doc, 'entries', { en: 'Open Source Projects', es: 'Proyectos open source' });
    expect(created.sectionId).toBe('open-source-projects');
    doc = created.doc;
    const repo = addField(doc, created.sectionId, 'url', { en: 'Repository', es: 'Repositorio' });
    doc = repo.doc;
    expect(section(doc, created.sectionId).fields.find((f) => f.id === repo.fieldId)?.role).toBe('url');

    const item = addItem(doc, created.sectionId);
    doc = item.doc;
    const titleField = section(doc, created.sectionId).fields.find((f) => f.role === 'title');
    if (!titleField) throw new Error('entries sections start with a title field');
    doc = setItemValue(doc, created.sectionId, item.itemId, titleField.id, {
      en: 'Test data generator',
      es: 'Generador de datos de prueba',
    });
    doc = setItemValue(
      doc,
      created.sectionId,
      item.itemId,
      repo.fieldId,
      'https://example.org/ana/generator',
    );
    valid(doc);

    // A second variant shows it; "General" hides it.
    const second = addVariant(doc, 'Open source');
    doc = setVariantSectionVisible(second.document, 'general', created.sectionId, false);
    const theme = loadTheme('minimal-ats');
    const html = (variantId: string, locale: string) => {
      const v = doc.variants.find((x) => x.id === variantId);
      if (!v) throw new Error('no variant');
      return renderHtml(resolveCv(doc, { ...v, locale }), theme, { fontFaces: '' });
    };
    expect(html(second.id, 'es')).toContain('Proyectos open source');
    expect(html(second.id, 'es')).toContain('Generador de datos de prueba');
    expect(html(second.id, 'en')).toContain('example.org/ana/generator');
    expect(html('general', 'en')).not.toContain('Open Source Projects');
  });

  it('duplicates a section with its items, without its theme role', () => {
    const dup = duplicateSection(fixtureDocument(), 'experience');
    if (!dup) throw new Error('not found');
    const copy = section(dup.doc, dup.sectionId);
    expect(copy.id).toBe('experience-copy');
    expect(copy.role).toBeUndefined();
    expect(copy.items).toEqual(section(fixtureDocument(), 'experience').items);
    expect(copy.title.en).toBe('Professional Experience (2)');
    expect(dup.doc.sections.findIndex((s) => s.id === dup.sectionId)).toBe(
      dup.doc.sections.findIndex((s) => s.id === 'experience') + 1,
    );
    valid(dup.doc);
  });

  it('removes a section with the variant settings that refer to it, after reporting the impact', () => {
    let doc = setVariantSectionVisible(fixtureDocument(), 'general', 'languages', false);
    doc = setVariantTextOverride(
      doc,
      'general',
      { sectionId: 'summary', itemId: 'summary', fieldId: 'text' },
      'en',
      'Other',
    );
    expect(planRemoveSection(doc, 'languages')).toEqual({ items: 3, variants: ['General'] });
    doc = removeSection(doc, 'languages');
    expect(doc.sections.map((s) => s.id)).not.toContain('languages');
    expect(doc.variants[0]?.sections).toEqual({});
    expect(doc.variants[0]?.textOverrides).toHaveLength(1);
    valid(doc);
  });

  it('reorders sections, items (which then become manually ordered) and fields', () => {
    let doc = moveSectionTo(fixtureDocument(), 'education', 0);
    expect(doc.sections[0]?.id).toBe('education');
    const exp = section(doc, 'experience');
    const last = exp.items[exp.items.length - 1]?.id ?? '';
    doc = moveItemTo(doc, 'experience', last, 0);
    expect(section(doc, 'experience').items[0]?.id).toBe(last);
    expect(section(doc, 'experience').sortMode).toBe('manual');
    doc = moveFieldTo(doc, 'experience', 'bullets', 0);
    expect(section(doc, 'experience').fields[0]?.id).toBe('bullets');
    valid(doc);
  });

  it('changes a section type keeping every field and value, adding what the new type needs', () => {
    const doc = fixtureDocument();
    expect(planSectionTypeChange(doc, 'skills', 'list')).toMatchObject({ items: 12, addedFields: [] });
    expect(planSectionTypeChange(doc, 'skills', 'list').notShown.length).toBeGreaterThan(0);
    const asList = changeSectionType(doc, 'skills', 'list');
    expect(section(asList, 'skills').items).toEqual(section(doc, 'skills').items);
    valid(asList);

    const achievements = section(doc, 'achievements');
    expect(planSectionTypeChange(doc, 'achievements', 'ratedList').addedFields).toEqual(['Level']);
    const rated = changeSectionType(doc, 'achievements', 'ratedList');
    expect(section(rated, 'achievements').fields).toHaveLength(achievements.fields.length + 1);
    expect(section(rated, 'achievements').items).toEqual(achievements.items);
    valid(rated);
    // And back: nothing was lost on the way.
    expect(section(changeSectionType(rated, 'achievements', 'list'), 'achievements').items).toEqual(
      achievements.items,
    );
  });

  it('knows which fields each type prints', () => {
    const skills = section(fixtureDocument(), 'skills');
    expect(fieldsShownByType('ratedList', skills.fields)).toEqual(['name', 'rating']);
    expect(fieldsShownByType('text', skills.fields)).toEqual(['name']);
  });
});

describe('fields from the UI', () => {
  it('adds fields with a sensible role, renames, hides and duplicates them with their values', () => {
    let doc = fixtureDocument();
    const added = addField(doc, 'experience', 'longText', { en: 'Context' });
    expect(section(added.doc, 'experience').fields.find((f) => f.id === 'context')).toMatchObject({
      type: 'longText',
      translatable: true,
      role: 'body',
    });
    doc = updateField(added.doc, 'experience', 'context', {
      label: { en: 'Project context' },
      visible: false,
    });
    expect(section(doc, 'experience').fields.find((f) => f.id === 'context')).toMatchObject({
      label: { en: 'Project context' },
      visible: false,
    });
    const dup = duplicateField(doc, 'experience', 'stack');
    const copy = section(dup.doc, 'experience');
    expect(copy.fields.find((f) => f.id === 'stack-copy')?.role).toBeUndefined();
    expect(copy.items.filter((i) => i.values['stack-copy'] !== undefined)).toHaveLength(
      copy.items.filter((i) => i.values.stack !== undefined).length,
    );
    valid(dup.doc);
  });

  it('removes a field and its values after reporting how many items had one; never the last field', () => {
    const doc = fixtureDocument();
    const withStack = section(doc, 'experience').items.filter(
      (i) => Array.isArray(i.values.stack) && i.values.stack.length > 0,
    ).length;
    expect(planRemoveField(doc, 'experience', 'stack')).toEqual({ itemsWithValue: withStack });
    const removed = removeField(doc, 'experience', 'stack');
    expect(section(removed, 'experience').items.every((i) => i.values.stack === undefined)).toBe(true);
    valid(removed);
    const summary = section(doc, 'summary');
    expect(removeField(doc, 'summary', summary.fields[0]?.id ?? '')).toEqual(doc);
  });
});

describe('changing field types without losing data', () => {
  it('converts exactly when it can (list ↔ text, period ↔ text, rating → number, select ↔ text)', () => {
    const doc = fixtureDocument();
    const bullets = changeFieldType(doc, 'experience', 'bullets', 'longText');
    expect(bullets.impact.inexact).toEqual([]);
    expect(bullets.impact.keepsOriginalAs).toBeNull();
    const first = section(bullets.doc, 'experience').items[0]?.values.bullets as Record<string, string>;
    expect(first.en?.split('\n').length).toBeGreaterThan(1);
    const back = changeFieldType(bullets.doc, 'experience', 'bullets', 'list');
    expect(section(back.doc, 'experience').items[0]?.values.bullets).toEqual(
      section(doc, 'experience').items[0]?.values.bullets,
    );

    const period = changeFieldType(doc, 'experience', 'period', 'text');
    expect(period.impact.inexact).toEqual([]);
    const periodBack = changeFieldType(period.doc, 'experience', 'period', 'dateRange');
    expect(periodBack.impact.inexact).toEqual([]);
    expect(section(periodBack.doc, 'experience').items.map((i) => i.values.period)).toEqual(
      section(doc, 'experience').items.map((i) => i.values.period),
    );

    expect(changeFieldType(doc, 'skills', 'rating', 'number').impact.inexact).toEqual([]);

    const status = changeFieldType(doc, 'certifications', 'status', 'text');
    expect(status.impact.inexact).toEqual([]);
    const statusBack = changeFieldType(status.doc, 'certifications', 'status', 'select');
    expect(statusBack.impact.inexact).toEqual([]);
    expect(
      section(statusBack.doc, 'certifications').fields.find((f) => f.id === 'status')?.options?.length,
    ).toBe(2);
    for (const d of [bullets.doc, back.doc, period.doc, periodBack.doc, status.doc, statusBack.doc]) valid(d);
  });

  it('keeps the original values in a hidden field when a conversion loses information', () => {
    const doc = fixtureDocument();
    const impact = planFieldTypeChange(doc, 'experience', 'location', 'date');
    expect(impact.withValue).toBeGreaterThan(0);
    expect(impact.inexact.length).toBe(impact.withValue);
    expect(impact.keepsOriginalAs).toBe('location-original');
    expect(doc).toEqual(fixtureDocument()); // planning changes nothing

    const { doc: next } = changeFieldType(doc, 'experience', 'location', 'date');
    const exp = section(next, 'experience');
    const backup = exp.fields.find((f) => f.id === 'location-original');
    expect(backup).toMatchObject({ visible: false, type: 'text', label: { en: 'Location (original)' } });
    for (const item of section(doc, 'experience').items) {
      expect(exp.items.find((i) => i.id === item.id)?.values['location-original']).toEqual(
        item.values.location,
      );
    }
    valid(next);
    // The hidden copy is not printed.
    const cv = resolveCv(next, defaultVariant('en'));
    expect(JSON.stringify(cv.sections.find((s) => s.id === 'experience'))).not.toContain(
      'Location (original)',
    );
  });

  it('making a field non-translatable keeps the default language and the rest in the hidden copy', () => {
    const doc = fixtureDocument();
    const impact = planFieldTranslatable(doc, 'experience', 'bullets', false);
    expect(impact.inexact.length).toBeGreaterThan(0);
    const { doc: next } = setFieldTranslatable(doc, 'experience', 'bullets', false);
    const exp = section(next, 'experience');
    expect(exp.fields.find((f) => f.id === 'bullets')?.translatable).toBe(false);
    expect(Array.isArray(exp.items[0]?.values.bullets)).toBe(true);
    expect(typeof (exp.items[0]?.values.bullets as unknown[])[0]).toBe('string');
    expect(exp.items[0]?.values['bullets-original']).toEqual(
      section(doc, 'experience').items[0]?.values.bullets,
    );
    valid(next);
  });

  it('turns an empty field into a valid choice field (with a default option)', () => {
    const added = addField(fixtureDocument(), 'skills', 'text', { en: 'Status' });
    const { doc } = changeFieldType(added.doc, 'skills', added.fieldId, 'select');
    expect(section(doc, 'skills').fields.find((f) => f.id === added.fieldId)?.options).toHaveLength(1);
    valid(doc);
  });

  it('never drops a value that exists only in another language', () => {
    for (const type of ['number', 'rating', 'select', 'dateRange', 'date', 'url'] as const) {
      const added = addField(fixtureDocument(), 'skills', 'text', { en: 'Extra' });
      const withValue = { ...added.doc };
      const doc = setItemValue(withValue, 'skills', 'cypress', added.fieldId, { en: '', es: '5' });
      const { doc: next, impact } = changeFieldType(doc, 'skills', added.fieldId, type);
      expect(impact.keepsOriginalAs, type).toBe(`${added.fieldId}-original`);
      expect(
        section(next, 'skills').items.find((i) => i.id === 'cypress')?.values[`${added.fieldId}-original`],
        type,
      ).toEqual({
        en: '',
        es: '5',
      });
      valid(next);
    }
  });

  it('rounds ratings and reports it', () => {
    let doc = fixtureDocument();
    const added = addField(doc, 'skills', 'number', { en: 'Years' });
    doc = setItemValue(added.doc, 'skills', 'cypress', added.fieldId, 4.3);
    const { doc: next, impact } = changeFieldType(doc, 'skills', added.fieldId, 'rating');
    expect(section(next, 'skills').items.find((i) => i.id === 'cypress')?.values[added.fieldId]).toBe(4.5);
    expect(impact.inexact).toEqual([{ itemId: 'cypress', before: '4.3' }]);
    valid(next);
  });
});

describe('addStandardSection (readiness fixes, ADR 0029)', () => {
  it('adds the preset with its role where the standard order puts it, with a free id', () => {
    const doc = fixtureDocument();
    doc.sections = doc.sections.filter((s) => s.role !== 'summary' && s.role !== 'education');
    const summary = addStandardSection(doc, 'summary');
    expect(summary.sectionId).toBe('summary');
    expect(summary.doc.sections[0]).toMatchObject({ id: 'summary', role: 'summary', items: [] });
    const education = addStandardSection(summary.doc, 'education');
    const roles = education.doc.sections.map((s) => s.role);
    expect(roles.indexOf('education')).toBe(roles.indexOf('earlierExperience') + 1);
    expect(parseDocument(education.doc).ok).toBe(true);
    // The id is taken: a second one gets another.
    expect(addStandardSection(fixtureDocument(), 'summary').sectionId).not.toBe('summary');
  });
});
