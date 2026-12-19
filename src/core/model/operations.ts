/**
 * Pure, immutable document operations used by the editor. Every function returns a NEW
 * document and never mutates its input, which makes undo/redo (Phase 6) a matter of
 * keeping snapshots.
 */
import { withText, type LocaleCode } from '../i18n/locales';
import { initialValue } from './field-values';
import { omitKey } from '../util/object';
import { newId } from './ids';
import type { CvDocument, Profile, Section, SectionItem } from './schema';

type SectionUpdater = (section: Section) => Section;

/** Returns the SAME document object when nothing changed, so callers can skip autosave. */
export function updateSection(doc: CvDocument, sectionId: string, update: SectionUpdater): CvDocument {
  const sections = doc.sections.map((s) => (s.id === sectionId ? update(s) : s));
  const changed = sections.some((s, i) => s !== doc.sections[i]);
  return changed ? { ...doc, sections } : doc;
}

export function updateItem(
  doc: CvDocument,
  sectionId: string,
  itemId: string,
  update: (item: SectionItem) => SectionItem,
): CvDocument {
  return updateSection(doc, sectionId, (s) => ({
    ...s,
    items: s.items.map((item) => (item.id === itemId ? update(item) : item)),
  }));
}

// ---------------------------------------------------------------- profile

export function setProfileField<K extends keyof Profile>(
  doc: CvDocument,
  key: K,
  value: Profile[K],
): CvDocument {
  return { ...doc, profile: { ...doc.profile, [key]: value } };
}

export function setProfileText(
  doc: CvDocument,
  key: 'headline' | 'location',
  locale: LocaleCode,
  text: string,
): CvDocument {
  return setProfileField(doc, key, withText(doc.profile[key], locale, text));
}

// ---------------------------------------------------------------- sections

export function setSectionTitle(
  doc: CvDocument,
  sectionId: string,
  locale: LocaleCode,
  text: string,
): CvDocument {
  return updateSection(doc, sectionId, (s) => ({ ...s, title: withText(s.title, locale, text) }));
}

export function setSectionFootnote(
  doc: CvDocument,
  sectionId: string,
  locale: LocaleCode,
  text: string,
): CvDocument {
  return updateSection(doc, sectionId, (s) => {
    const footnote = withText(s.footnote, locale, text);
    if (Object.keys(footnote).length > 0) return { ...s, footnote };
    const rest = { ...s };
    delete rest.footnote;
    return rest;
  });
}

export function setSectionVisible(doc: CvDocument, sectionId: string, visible: boolean): CvDocument {
  return updateSection(doc, sectionId, (s) => ({ ...s, visible }));
}

export function setSectionSortMode(
  doc: CvDocument,
  sectionId: string,
  sortMode: Section['sortMode'],
): CvDocument {
  return updateSection(doc, sectionId, (s) => ({ ...s, sortMode }));
}

// ---------------------------------------------------------------- items

export function addItem(
  doc: CvDocument,
  sectionId: string,
  atIndex?: number,
): { doc: CvDocument; itemId: string } {
  const section = doc.sections.find((s) => s.id === sectionId);
  if (!section) return { doc, itemId: '' };
  const itemId = newId(
    section.id,
    section.items.map((i) => i.id),
  );
  const values: Record<string, unknown> = {};
  for (const field of section.fields) {
    const value = initialValue(field);
    if (value !== undefined) values[field.id] = value;
  }
  const item: SectionItem = { id: itemId, visible: true, values };
  const next = updateSection(doc, sectionId, (s) => {
    const items = [...s.items];
    items.splice(atIndex ?? items.length, 0, item);
    return { ...s, items };
  });
  return { doc: next, itemId };
}

export function removeItem(doc: CvDocument, sectionId: string, itemId: string): CvDocument {
  return updateSection(doc, sectionId, (s) => ({ ...s, items: s.items.filter((i) => i.id !== itemId) }));
}

/** Moves an item by `delta` positions (−1 = up). Switches the section to manual order. */
export function moveItem(doc: CvDocument, sectionId: string, itemId: string, delta: number): CvDocument {
  return updateSection(doc, sectionId, (s) => {
    const from = s.items.findIndex((i) => i.id === itemId);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= s.items.length) return s;
    const items = [...s.items];
    const [moved] = items.splice(from, 1);
    if (moved) items.splice(to, 0, moved);
    return { ...s, items, sortMode: 'manual' };
  });
}

export function setItemVisible(
  doc: CvDocument,
  sectionId: string,
  itemId: string,
  visible: boolean,
): CvDocument {
  return updateItem(doc, sectionId, itemId, (i) => ({ ...i, visible }));
}

/** Sets a raw field value; `undefined` removes it. */
export function setItemValue(
  doc: CvDocument,
  sectionId: string,
  itemId: string,
  fieldId: string,
  value: unknown,
): CvDocument {
  return updateItem(doc, sectionId, itemId, (item) => {
    const values = value === undefined ? omitKey(item.values, fieldId) : { ...item.values, [fieldId]: value };
    return { ...item, values };
  });
}

// ---------------------------------------------------------------- locales

export type LocaleChangeError = 'invalidCode' | 'alreadyExists' | 'notFound' | 'isDefault' | 'lastLocale';

export function addLocale(doc: CvDocument, code: LocaleCode): CvDocument | LocaleChangeError {
  if (!/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(code)) return 'invalidCode';
  if (doc.locales.available.includes(code)) return 'alreadyExists';
  return { ...doc, locales: { ...doc.locales, available: [...doc.locales.available, code] } };
}

/**
 * Removes a locale from the list of content languages. Texts in that language are KEPT
 * in the data (no data loss): adding the locale back restores them.
 */
export function removeLocale(doc: CvDocument, code: LocaleCode): CvDocument | LocaleChangeError {
  if (!doc.locales.available.includes(code)) return 'notFound';
  if (doc.locales.default === code) return 'isDefault';
  if (doc.locales.available.length === 1) return 'lastLocale';
  return {
    ...doc,
    locales: { ...doc.locales, available: doc.locales.available.filter((l) => l !== code) },
    // Variants in the removed language fall back to the default language.
    variants: doc.variants.map((v) => (v.locale === code ? { ...v, locale: doc.locales.default } : v)),
  };
}

export function setDefaultLocale(doc: CvDocument, code: LocaleCode): CvDocument | LocaleChangeError {
  if (!doc.locales.available.includes(code)) return 'notFound';
  return { ...doc, locales: { ...doc.locales, default: code } };
}
