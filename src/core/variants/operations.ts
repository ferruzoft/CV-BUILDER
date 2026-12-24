/**
 * Pure, immutable operations on the variants of a document (the Variants and Export screens call
 * them through the project store). A variant never changes the base data: everything here writes
 * only into `doc.variants`.
 */
import type { LocaleCode } from '../i18n/locales';
import { newId, uniqueId } from '../model/ids';
import type { CustomProperty, CvDocument, SectionOverride, Variant, VariantMetadata } from '../model/schema';
import { omitKey, withoutKey } from '../util/object';
import { defaultVariant } from './schema';

export type VariantError = 'lastVariant' | 'notFound';

export function findVariant(doc: CvDocument, id: string): Variant | undefined {
  return doc.variants.find((v) => v.id === id);
}

export function updateVariant(doc: CvDocument, id: string, update: (v: Variant) => Variant): CvDocument {
  return { ...doc, variants: doc.variants.map((v) => (v.id === id ? update(v) : v)) };
}

/** A new variant (copy of `from`, or the defaults) appended to the list. */
export function addVariant(
  doc: CvDocument,
  name: string,
  from?: Variant,
): { document: CvDocument; id: string } {
  const id = uniqueId(
    name,
    doc.variants.map((v) => v.id),
  );
  const base = from ? structuredClone(from) : defaultVariant(doc.locales.default);
  // The schema caps names at 80 characters ("… (copy)" can exceed it).
  const variant: Variant = { ...base, id, name: (name.trim() || id).slice(0, 80).trim() };
  return { document: { ...doc, variants: [...doc.variants, variant] }, id };
}

export function duplicateVariant(
  doc: CvDocument,
  id: string,
  name: string,
): { document: CvDocument; id: string } | VariantError {
  const source = findVariant(doc, id);
  return source ? addVariant(doc, name, source) : 'notFound';
}

export function removeVariant(doc: CvDocument, id: string): CvDocument | VariantError {
  if (!findVariant(doc, id)) return 'notFound';
  if (doc.variants.length <= 1) return 'lastVariant';
  return { ...doc, variants: doc.variants.filter((v) => v.id !== id) };
}

// ------------------------------------------------------------------ sections and items

function withSection(
  v: Variant,
  sectionId: string,
  update: (o: SectionOverride) => SectionOverride,
): Variant {
  const next = update(v.sections?.[sectionId] ?? {});
  const empty = Object.keys(next).length === 0;
  const sections = empty ? omitKey(v.sections ?? {}, sectionId) : { ...v.sections, [sectionId]: next };
  const rest = withoutKey(v, 'sections');
  return Object.keys(sections).length === 0 ? rest : { ...rest, sections };
}

export function setVariantSectionVisible(doc: CvDocument, id: string, sectionId: string, visible: boolean) {
  const base = doc.sections.find((s) => s.id === sectionId)?.visible ?? true;
  return updateVariant(doc, id, (v) =>
    withSection(v, sectionId, (o) => {
      const rest = withoutKey(o, 'visible');
      return visible === base ? rest : { ...rest, visible };
    }),
  );
}

export function setVariantItemVisible(
  doc: CvDocument,
  id: string,
  sectionId: string,
  itemId: string,
  visible: boolean,
) {
  const base =
    doc.sections.find((s) => s.id === sectionId)?.items.find((i) => i.id === itemId)?.visible ?? true;
  return updateVariant(doc, id, (v) =>
    withSection(v, sectionId, (o) => {
      const items = visible === base ? omitKey(o.items ?? {}, itemId) : { ...o.items, [itemId]: visible };
      const rest = withoutKey(o, 'items');
      return Object.keys(items).length === 0 ? rest : { ...rest, items };
    }),
  );
}

export function setVariantSectionLimit(
  doc: CvDocument,
  id: string,
  sectionId: string,
  limit: 'maxBullets' | 'hideEndedBefore',
  value: number | undefined,
) {
  return updateVariant(doc, id, (v) =>
    withSection(v, sectionId, (o) => {
      const rest = withoutKey(o, limit);
      return value === undefined ? rest : { ...rest, [limit]: value };
    }),
  );
}

/** Section ids in the order this variant shows them. */
export function variantSectionOrder(doc: CvDocument, v: Variant): string[] {
  const ids = doc.sections.map((s) => s.id);
  const listed = [...new Set(v.sectionOrder ?? [])].filter((s) => ids.includes(s));
  return [...listed, ...ids.filter((s) => !listed.includes(s))];
}

export function moveVariantSection(
  doc: CvDocument,
  id: string,
  sectionId: string,
  delta: number,
): CvDocument {
  return updateVariant(doc, id, (v) => {
    const order = variantSectionOrder(doc, v);
    const from = order.indexOf(sectionId);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= order.length) return v;
    order.splice(from, 1);
    order.splice(to, 0, sectionId);
    const same = order.every((s, i) => s === doc.sections[i]?.id);
    const rest = withoutKey(v, 'sectionOrder');
    return same ? rest : { ...rest, sectionOrder: order };
  });
}

/** Sets (or, with `undefined`, removes) the variant's text for one field in one language. */
export function setVariantTextOverride(
  doc: CvDocument,
  id: string,
  target: { sectionId: string; itemId: string; fieldId: string },
  locale: LocaleCode,
  value: string | undefined,
): CvDocument {
  return updateVariant(doc, id, (v) => {
    const list = v.textOverrides ?? [];
    const same = (o: { sectionId: string; itemId: string; fieldId: string }) =>
      o.sectionId === target.sectionId && o.itemId === target.itemId && o.fieldId === target.fieldId;
    const current = list.find(same);
    const values =
      value === undefined || value.trim() === ''
        ? omitKey(current?.value ?? {}, locale)
        : { ...current?.value, [locale]: value };
    const others = list.filter((o) => !same(o));
    const next = Object.keys(values).length === 0 ? others : [...others, { ...target, value: values }];
    const rest = withoutKey(v, 'textOverrides');
    return next.length === 0 ? rest : { ...rest, textOverrides: next };
  });
}

// ------------------------------------------------------------------ metadata

function withMetadata(v: Variant, update: (m: VariantMetadata) => VariantMetadata): Variant {
  const next = update(v.metadata ?? {});
  const rest = withoutKey(v, 'metadata');
  return Object.keys(next).length === 0 ? rest : { ...rest, metadata: next };
}

export type MetadataTextField = 'title' | 'subject' | 'description' | 'category';

/** Sets the variant's value for a field in one language; `undefined` resets it to the proposal. */
export function setVariantMetadataText(
  doc: CvDocument,
  id: string,
  field: MetadataTextField,
  locale: LocaleCode,
  value: string | undefined,
): CvDocument {
  return updateVariant(doc, id, (v) =>
    withMetadata(v, (m) => {
      const values = value === undefined ? omitKey(m[field] ?? {}, locale) : { ...m[field], [locale]: value };
      const rest = withoutKey(m, field);
      return Object.keys(values).length === 0 ? rest : { ...rest, [field]: values };
    }),
  );
}

export function setVariantKeywords(
  doc: CvDocument,
  id: string,
  locale: LocaleCode,
  keywords: string[] | undefined,
): CvDocument {
  return updateVariant(doc, id, (v) =>
    withMetadata(v, (m) => {
      const values =
        keywords === undefined ? omitKey(m.keywords ?? {}, locale) : { ...m.keywords, [locale]: keywords };
      const rest = withoutKey(m, 'keywords');
      return Object.keys(values).length === 0 ? rest : { ...rest, keywords: values };
    }),
  );
}

export function setVariantAuthor(doc: CvDocument, id: string, author: string | undefined): CvDocument {
  return updateVariant(doc, id, (v) =>
    withMetadata(v, (m) => {
      const rest = withoutKey(m, 'author');
      return author === undefined ? rest : { ...rest, author };
    }),
  );
}

export function setVariantOmitGenerator(doc: CvDocument, id: string, omit: boolean): CvDocument {
  return updateVariant(doc, id, (v) =>
    withMetadata(v, (m) => {
      const rest = withoutKey(m, 'omitGenerator');
      return omit ? { ...rest, omitGenerator: true } : rest;
    }),
  );
}

/**
 * Edits the variant's custom properties. The first edit copies the document's list into the variant,
 * so the change applies to this variant only.
 */
export function editVariantProperties(
  doc: CvDocument,
  id: string,
  update: (props: CustomProperty[]) => CustomProperty[],
): CvDocument {
  return updateVariant(doc, id, (v) =>
    withMetadata(v, (m) => ({
      ...m,
      customProperties: update(structuredClone(m.customProperties ?? doc.metadata.customProperties)),
    })),
  );
}

export function addVariantProperty(doc: CvDocument, id: string, key: string, value: string): CvDocument {
  return editVariantProperties(doc, id, (props) => [
    ...props,
    {
      id: newId(
        'prop',
        props.map((p) => p.id),
      ),
      key,
      value,
    },
  ]);
}

/** Back to the document's custom properties. */
export function resetVariantProperties(doc: CvDocument, id: string): CvDocument {
  return updateVariant(doc, id, (v) =>
    withMetadata(v, (m) => {
      const rest = withoutKey(m, 'customProperties');
      return rest;
    }),
  );
}

/** Variants that use `from` switch to `to` (e.g. after the theme `from` was deleted). */
export function replaceVariantTheme(doc: CvDocument, from: string, to: string): CvDocument {
  return doc.variants.some((v) => v.themeId === from)
    ? { ...doc, variants: doc.variants.map((v) => (v.themeId === from ? { ...v, themeId: to } : v)) }
    : doc;
}
