/**
 * Runtime bridge between field DEFINITIONS (data) and Zod validators.
 *
 * Value shape by field type:
 *
 * | type      | translatable          | not translatable |
 * | --------- | --------------------- | ---------------- |
 * | text      | LocalizedText         | string           |
 * | longText  | LocalizedText         | string           |
 * | list      | LocalizedText[]       | string[]         |
 * | tags      | LocalizedList         | string[]         |
 * | date      | —                     | "yyyy" / "yyyy-mm" |
 * | dateRange | —                     | { start, end } (end null = current) |
 * | url       | —                     | string           |
 * | number    | —                     | number           |
 * | rating    | —                     | number 0..max, step 0.5 |
 * | select    | —                     | option id        |
 */
import { z } from 'zod';
import { dateSortKey } from '../dates/partial-date';
import { DEFAULT_RATING_MAX, RATING_STEP } from '../rating/rating';
import {
  dateRangeSchema,
  localizedListSchema,
  localizedTextSchema,
  partialDateSchema,
  type FieldDefinition,
} from './schema';

/** Zod schema for the SHAPE of a field value (types, formats, ranges). `undefined` = not set. */
export function fieldValueSchema(field: FieldDefinition): z.ZodType {
  switch (field.type) {
    case 'text':
    case 'longText':
      return field.translatable ? localizedTextSchema : z.string();
    case 'list':
      return field.translatable ? z.array(localizedTextSchema) : z.array(z.string());
    case 'tags':
      return field.translatable ? localizedListSchema : z.array(z.string());
    case 'date':
      return partialDateSchema;
    case 'dateRange':
      return dateRangeSchema.refine(
        (r) =>
          r.start === null || r.end === null || dateSortKey(r.start, 'start') <= dateSortKey(r.end, 'end'),
        'Start date is after end date',
      );
    case 'url':
      return z.string();
    case 'number':
      return z.number();
    case 'rating':
      return z
        .number()
        .min(0)
        .max(field.max ?? DEFAULT_RATING_MAX)
        .multipleOf(RATING_STEP, 'Ratings use steps of 0.5');
    case 'select': {
      const ids = (field.options ?? []).map((o) => o.id);
      return z.string().refine((v) => ids.includes(v), 'Unknown option');
    }
  }
}

/** Schema for a whole item's `values`, built from the section's field definitions. */
export function itemValuesSchema(fields: readonly FieldDefinition[]): z.ZodType<Record<string, unknown>> {
  const shape: Record<string, z.ZodType> = {};
  for (const field of fields) shape[field.id] = fieldValueSchema(field).optional();
  // Unknown keys are tolerated: they may belong to a field that was deleted and can be restored.
  return z.looseObject(shape);
}

/** Empty value for a new item: the field's default when valid, otherwise an empty value of the right shape. */
export function initialValue(field: FieldDefinition): unknown {
  if (field.defaultValue !== undefined && fieldValueSchema(field).safeParse(field.defaultValue).success) {
    return structuredClone(field.defaultValue);
  }
  switch (field.type) {
    case 'text':
    case 'longText':
      return field.translatable ? {} : '';
    case 'list':
      return [];
    case 'tags':
      return field.translatable ? {} : [];
    default:
      // dateRange included: an empty range is "not set" (undefined). `{ start: null, end: null }`
      // would mean "current, start unknown".
      return undefined;
  }
}

/** True when the value carries content in `locale` (or at all, for non-translatable values). */
export function hasValue(field: FieldDefinition, value: unknown, locale?: string): boolean {
  if (value === undefined || value === null) return false;
  const filled = (s: unknown): boolean => typeof s === 'string' && s.trim() !== '';
  switch (field.type) {
    case 'text':
    case 'longText':
      if (!field.translatable) return filled(value);
      if (typeof value !== 'object') return false;
      return locale === undefined
        ? Object.values(value).some(filled)
        : filled((value as Record<string, unknown>)[locale]);
    case 'list':
      if (!Array.isArray(value)) return false;
      if (!field.translatable) return value.some(filled);
      return value.some((entry: unknown) =>
        typeof entry === 'object' && entry !== null
          ? locale === undefined
            ? Object.values(entry).some(filled)
            : filled((entry as Record<string, unknown>)[locale])
          : false,
      );
    case 'tags':
      if (!field.translatable) return Array.isArray(value) && value.some(filled);
      if (typeof value !== 'object') return false;
      return Object.entries(value as Record<string, unknown>).some(
        ([l, list]) => (locale === undefined || l === locale) && Array.isArray(list) && list.some(filled),
      );
    case 'dateRange': {
      const r = value as { start?: unknown; end?: unknown };
      return filled(r.start) || filled(r.end);
    }
    case 'url':
    case 'date':
    case 'select':
      return filled(value);
    case 'number':
    case 'rating':
      return typeof value === 'number';
  }
}
