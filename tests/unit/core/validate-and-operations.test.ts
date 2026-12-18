import { describe, expect, it } from 'vitest';
import {
  addItem,
  addLocale,
  moveItem,
  removeItem,
  removeLocale,
  setDefaultLocale,
  setItemValue,
  setItemVisible,
  setProfileText,
  setSectionFootnote,
  setSectionTitle,
  setSectionVisible,
} from '@core/model/operations';
import { parseDocument, validateContent } from '@core/model/validate';
import { fixtureDocument, section } from './helpers';

describe('validateContent', () => {
  it('the fixture has no content errors', () => {
    expect(validateContent(fixtureDocument()).filter((i) => i.severity === 'error')).toEqual([]);
  });

  it('reports invalid values with their location', () => {
    const doc = setItemValue(fixtureDocument(), 'skills', 'cypress', 'rating', 4.2);
    const issues = validateContent(doc);
    expect(issues).toContainEqual(
      expect.objectContaining({
        severity: 'error',
        code: 'invalidValue',
        location: { sectionId: 'skills', itemId: 'cypress', fieldId: 'rating' },
      }),
    );
  });

  it('reports empty required fields as warnings in the default locale', () => {
    const { doc, itemId } = addItem(fixtureDocument(), 'experience');
    const issues = validateContent(doc).filter((i) => i.location.itemId === itemId);
    expect(issues.map((i) => i.location.fieldId).sort()).toEqual(['company', 'role']);
    expect(issues.every((i) => i.severity === 'warning' && i.location.locale === 'en')).toBe(true);
  });
});

describe('operations are pure and keep the document valid', () => {
  it('never mutates the input', () => {
    const doc = fixtureDocument();
    const snapshot = structuredClone(doc);
    setSectionTitle(doc, 'skills', 'es', 'Competencias');
    setItemValue(doc, 'skills', 'cypress', 'rating', 3);
    addItem(doc, 'experience');
    moveItem(doc, 'certifications', 'scrum-basics', -1);
    expect(doc).toEqual(snapshot);
  });

  it('edits a translatable text in one locale only', () => {
    const doc = setProfileText(fixtureDocument(), 'headline', 'es', 'Nuevo titular');
    expect(doc.profile.headline.es).toBe('Nuevo titular');
    expect(doc.profile.headline.en).toBe('Senior QA Engineer · Test Automation (QA)');
  });

  it('removing all footnote text removes the key', () => {
    let doc = fixtureDocument();
    for (const l of ['en', 'es', 'pt']) doc = setSectionFootnote(doc, 'skills', l, '');
    expect('footnote' in section(doc, 'skills')).toBe(false);
    expect(parseDocument(doc).ok).toBe(true);
  });

  it('adds items with initial values and a unique readable id', () => {
    const { doc, itemId } = addItem(fixtureDocument(), 'experience');
    expect(itemId).toMatch(/^experience-[a-z0-9]{6}$/);
    const item = section(doc, 'experience').items.at(-1);
    expect(item?.values).toEqual({ company: {}, role: {}, location: {}, bullets: [], stack: [] });
    expect(parseDocument(doc).ok).toBe(true);
  });

  it('moves items and switches to manual order', () => {
    const doc = moveItem(fixtureDocument(), 'experience', 'contoso-retail', -1);
    expect(section(doc, 'experience').items[0]?.id).toBe('contoso-retail');
    expect(section(doc, 'experience').sortMode).toBe('manual');
    expect(moveItem(doc, 'experience', 'contoso-retail', -1)).toBe(doc); // out of bounds: no-op
  });

  it('removes items, toggles visibility', () => {
    let doc = removeItem(fixtureDocument(), 'achievements', 'ach-1');
    expect(section(doc, 'achievements').items.map((i) => i.id)).toEqual(['ach-2']);
    doc = setItemVisible(doc, 'achievements', 'ach-2', false);
    doc = setSectionVisible(doc, 'achievements', false);
    expect(section(doc, 'achievements').visible).toBe(false);
    expect(section(doc, 'achievements').items[0]?.visible).toBe(false);
  });

  it('setItemValue(undefined) deletes the value', () => {
    const doc = setItemValue(
      fixtureDocument(),
      'certifications',
      'leadership-course',
      'short-title',
      undefined,
    );
    expect(section(doc, 'certifications').items[1]?.values['short-title']).toBeUndefined();
  });
});

describe('content locales', () => {
  it('adds a locale and validates its code', () => {
    const doc = addLocale(fixtureDocument(), 'fr');
    expect(typeof doc !== 'string' && doc.locales.available).toEqual(['en', 'es', 'pt', 'fr']);
    expect(addLocale(fixtureDocument(), 'French')).toBe('invalidCode');
    expect(addLocale(fixtureDocument(), 'es')).toBe('alreadyExists');
    expect(typeof addLocale(fixtureDocument(), 'pt-BR')).toBe('object');
  });

  it('removing a locale keeps its texts (re-adding restores them)', () => {
    const removed = removeLocale(fixtureDocument(), 'pt');
    if (typeof removed === 'string') throw new Error(removed);
    expect(removed.locales.available).toEqual(['en', 'es']);
    expect(removed.profile.headline.pt).toBeDefined();
    const restored = addLocale(removed, 'pt');
    expect(typeof restored !== 'string' && restored.locales.available).toContain('pt');
  });

  it('cannot remove the default or the last locale', () => {
    expect(removeLocale(fixtureDocument(), 'en')).toBe('isDefault');
    const doc = setDefaultLocale(fixtureDocument(), 'es');
    expect(typeof doc !== 'string' && doc.locales.default).toBe('es');
    expect(setDefaultLocale(fixtureDocument(), 'fr')).toBe('notFound');
  });
});
