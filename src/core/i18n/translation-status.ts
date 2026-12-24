/**
 * Translation status of the document's content.
 *
 * A translatable value is:
 *  - EMPTY    when no locale has content (nothing to translate; not reported),
 *  - COMPLETE when every available locale has content,
 *  - MISSING  otherwise (reported as a gap listing the missing locales).
 */
import { fittingValue, hasValue } from '../model/field-values';
import { itemValue } from '../model/item-value';
import type { CvDocument, FieldDefinition } from '../model/schema';
import { isFilled, type LocaleCode, type LocalizedList, type LocalizedText } from './locales';

export type GapTarget =
  | { area: 'profile'; key: 'headline' | 'location' }
  | { area: 'metadata'; key: 'title' | 'subject' | 'description' | 'keywords' }
  | { area: 'customProperty'; propertyId: string }
  | { area: 'ratingLevel'; levelId: string }
  | { area: 'sectionTitle'; sectionId: string }
  | { area: 'sectionFootnote'; sectionId: string }
  | { area: 'fieldLabel'; sectionId: string; fieldId: string }
  | { area: 'optionLabel'; sectionId: string; fieldId: string; optionId: string }
  | { area: 'item'; sectionId: string; itemId: string; fieldId: string; index?: number };

export interface TranslationGap {
  target: GapTarget;
  /** Locales with no content for this value. */
  missing: LocaleCode[];
  /** A locale that has content (to show as reference), preferring the default locale. */
  sourceLocale: LocaleCode;
}

function textGap(value: LocalizedText | undefined, locales: readonly LocaleCode[], preferred: LocaleCode) {
  if (!value) return null;
  const filled = locales.filter((l) => isFilled(value[l]));
  if (filled.length === 0 || filled.length === locales.length) return null;
  return {
    missing: locales.filter((l) => !filled.includes(l)),
    sourceLocale: filled.includes(preferred) ? preferred : (filled[0] ?? preferred),
  };
}

function listGap(value: LocalizedList | undefined, locales: readonly LocaleCode[], preferred: LocaleCode) {
  if (!value) return null;
  const filled = locales.filter((l) => (value[l] ?? []).some((s) => isFilled(s)));
  if (filled.length === 0 || filled.length === locales.length) return null;
  return {
    missing: locales.filter((l) => !filled.includes(l)),
    sourceLocale: filled.includes(preferred) ? preferred : (filled[0] ?? preferred),
  };
}

/** Missing locales for one item value (used by the per-field badge in the editor). */
export function missingLocalesForValue(
  field: FieldDefinition,
  value: unknown,
  locales: readonly LocaleCode[],
): LocaleCode[] {
  if (!field.translatable || !hasValue(field, value)) return [];
  if (field.type === 'list' && Array.isArray(value)) {
    // A bullet list is complete in a locale only when EVERY bullet has text in it.
    const entries = value.filter((e): e is LocalizedText => typeof e === 'object' && e !== null);
    return locales.filter((l) => entries.some((e) => Object.values(e).some(isFilled) && !isFilled(e[l])));
  }
  return locales.filter((l) => !hasValue(field, value, l));
}

export function translationGaps(doc: CvDocument): TranslationGap[] {
  const locales = doc.locales.available;
  const pref = doc.locales.default;
  const gaps: TranslationGap[] = [];
  const push = (target: GapTarget, gap: ReturnType<typeof textGap>) => {
    if (gap) gaps.push({ target, ...gap });
  };

  push({ area: 'profile', key: 'headline' }, textGap(doc.profile.headline, locales, pref));
  push({ area: 'profile', key: 'location' }, textGap(doc.profile.location, locales, pref));

  for (const key of ['title', 'subject', 'description'] as const) {
    push({ area: 'metadata', key }, textGap(doc.metadata[key], locales, pref));
  }
  push({ area: 'metadata', key: 'keywords' }, listGap(doc.metadata.keywords, locales, pref));
  for (const prop of doc.metadata.customProperties) {
    if (typeof prop.value !== 'string') {
      push({ area: 'customProperty', propertyId: prop.id }, textGap(prop.value, locales, pref));
    }
  }
  for (const level of doc.ratingLevels) {
    push({ area: 'ratingLevel', levelId: level.id }, textGap(level.label, locales, pref));
  }

  for (const section of doc.sections) {
    const sectionId = section.id;
    push({ area: 'sectionTitle', sectionId }, textGap(section.title, locales, pref));
    push({ area: 'sectionFootnote', sectionId }, textGap(section.footnote, locales, pref));
    for (const field of section.fields) {
      push({ area: 'fieldLabel', sectionId, fieldId: field.id }, textGap(field.label, locales, pref));
      for (const option of field.options ?? []) {
        push(
          { area: 'optionLabel', sectionId, fieldId: field.id, optionId: option.id },
          textGap(option.label, locales, pref),
        );
      }
    }
    for (const item of section.items) {
      for (const field of section.fields) {
        if (!field.translatable) continue;
        const value = fittingValue(field, itemValue(item, field.id));
        const target = { area: 'item', sectionId, itemId: item.id, fieldId: field.id } as const;
        if (field.type === 'list' && Array.isArray(value)) {
          value.forEach((entry: unknown, index) => {
            if (typeof entry === 'object' && entry !== null) {
              push({ ...target, index }, textGap(entry as LocalizedText, locales, pref));
            }
          });
        } else if (field.type === 'tags') {
          push(target, listGap(value as LocalizedList | undefined, locales, pref));
        } else if (typeof value === 'object' && value !== null) {
          push(target, textGap(value as LocalizedText, locales, pref));
        }
      }
    }
  }
  return gaps;
}

/** Number of gaps per locale. */
export function gapsPerLocale(
  gaps: readonly TranslationGap[],
  locales: readonly LocaleCode[],
): Record<LocaleCode, number> {
  const counts: Record<LocaleCode, number> = Object.fromEntries(locales.map((l) => [l, 0]));
  for (const gap of gaps) for (const l of gap.missing) counts[l] = (counts[l] ?? 0) + 1;
  return counts;
}
