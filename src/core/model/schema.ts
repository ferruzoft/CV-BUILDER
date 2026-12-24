/**
 * Generic CV document model (schemaVersion 2).
 *
 * The CV is NOT hard-coded as "experience", "education"… Instead it is a list of
 * SECTIONS, each with a TYPE and user-defined FIELDS. Field definitions are data,
 * stored in the document, and turned into Zod validators at runtime
 * (see ./field-values.ts). See docs/adr/0006-generic-section-model.md.
 */
import { z } from 'zod';
import { LOCALE_CODE_PATTERN } from '../i18n/locales';
import { PARTIAL_DATE_PATTERN } from '../dates/partial-date';
import { ruleProblem } from '../import/problem-codes';

export const CURRENT_SCHEMA_VERSION = 3;

/**
 * Deepest nesting a free-form value (item values, field defaults) may have. Real values use three or four levels; a
 * file nested thousands of levels deep would be saved and then fail to reach the window (SA-20261223-01).
 */
export const MAX_VALUE_DEPTH = 32;

/** Most items one section (or one imported list) may hold: far more than any CV, few enough to stay fast. */
export const MAX_SECTION_ITEMS = 1000;

/**
 * Most of each thing a document may hold: far more than any CV, few enough that no screen or export has to do work
 * that multiplies them (SA-20261223-25). A file within the size limit could otherwise freeze the app at every start.
 */
export const MAX_SECTIONS = 100;
export const MAX_SECTION_FIELDS = 100;
export const MAX_SELECT_OPTIONS = 500;
export const MAX_RATING_LEVELS = 50;
/** Languages of a CV, and so of its texts (an item's values are free-form: {@link MAX_DOCUMENT_VALUES} bounds them). */
export const MAX_LOCALES = 100;
export const MAX_VARIANTS = 500;
/** Text overrides of one variant. */
export const MAX_TEXT_OVERRIDES = 2000;
/** Items of all the sections together: each one is a row on screen and in every export. */
export const MAX_DOCUMENT_ITEMS = 10_000;
/** Items × fields plus every entry written inside the values: what the editor validates and an export resolves. */
export const MAX_DOCUMENT_VALUES = 50_000;

function withinDepth(value: unknown, levels: number): boolean {
  if (value === null || typeof value !== 'object') return true;
  if (levels === 0) return false;
  for (const child of Array.isArray(value) ? value : Object.values(value)) {
    if (!withinDepth(child, levels - 1)) return false;
  }
  return true;
}

/** Any JSON value, at most {@link MAX_VALUE_DEPTH} levels deep (checked without deep recursion). */
const freeValueSchema = z.unknown().refine((value) => withinDepth(value, MAX_VALUE_DEPTH), {
  error: `Nested more than ${MAX_VALUE_DEPTH} levels deep`,
  params: ruleProblem('tooDeep', { max: MAX_VALUE_DEPTH }),
});

/** How many values a section holds, counted without recursion and only until `limit` is passed. */
function countValues({ items, fields }: Section, limit: number): number {
  let count = items.length * fields.length;
  const pending: unknown[] = [];
  for (const { defaultValue } of fields) pending.push(defaultValue);
  for (const { values } of items) pending.push(values);
  while (pending.length > 0 && count <= limit) {
    const value = pending.pop();
    if (value === null || typeof value !== 'object') continue;
    const children: unknown[] = Array.isArray(value) ? value : Object.values(value);
    count += children.length;
    if (count <= limit) for (const child of children) pending.push(child);
  }
  return count;
}

// ---------------------------------------------------------------- primitives

export const localeCodeSchema = z.string().regex(LOCALE_CODE_PATTERN, 'Invalid locale code');

const inFewLanguages = (value: Readonly<Record<string, unknown>>) => Object.keys(value).length <= MAX_LOCALES;
const IN_FEW_LANGUAGES = {
  error: `A text in more than ${String(MAX_LOCALES)} languages`,
  params: ruleProblem('tooManyLanguages', { max: MAX_LOCALES }),
};

/** What the schema says of a value that is not a group of languages: an import error explains how to write it. */
export const PER_LANGUAGE = 'Expected a text per language';
export const LIST_PER_LANGUAGE = 'Expected a list per language';
const orSay = (message: string) => ({
  error: (issue: { code?: string }) => (issue.code === 'invalid_type' ? message : undefined),
});

export const localizedTextSchema = z
  .record(localeCodeSchema, z.string(), orSay(PER_LANGUAGE))
  .refine(inFewLanguages, IN_FEW_LANGUAGES);
export const localizedListSchema = z
  .record(localeCodeSchema, z.array(z.string()).max(MAX_SECTION_ITEMS), orSay(LIST_PER_LANGUAGE))
  .refine(inFewLanguages, IN_FEW_LANGUAGES);
export const partialDateSchema = z.string().regex(PARTIAL_DATE_PATTERN, 'Expected yyyy or yyyy-mm');
export const dateRangeSchema = z.strictObject({
  start: partialDateSchema.nullable(),
  end: partialDateSchema.nullable(),
});

/** Readable, git-friendly ids: `experience`, `northwind-logistics`, `item-k3f9x2`. */
export const idSchema = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[a-z0-9][a-z0-9-]*$/, 'Ids use lowercase letters, digits and dashes');

// ---------------------------------------------------------------- fields

export const FIELD_TYPES = [
  'text',
  'longText',
  'date',
  'dateRange',
  'url',
  'number',
  'rating',
  'tags',
  'list',
  'select',
] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

/** Field types whose value can differ per language. */
export const TRANSLATABLE_FIELD_TYPES: readonly FieldType[] = ['text', 'longText', 'tags', 'list'];

/**
 * Semantic hint telling themes what a field means, so a user-defined section can be laid
 * out without code: e.g. a "Projects" section with fields (name: title, repo: url, period: period).
 */
export const FIELD_ROLES = [
  'title',
  'subtitle',
  'organization',
  'location',
  'date',
  'period',
  'body',
  'bullets',
  'tags',
  'rating',
  'level',
  'url',
  'label',
  'status',
  'shortTitle',
  'detail',
] as const;
export type FieldRole = (typeof FIELD_ROLES)[number];

export const selectOptionSchema = z.strictObject({
  id: idSchema,
  label: localizedTextSchema,
});

export const fieldDefinitionSchema = z
  .strictObject({
    id: idSchema,
    label: localizedTextSchema,
    type: z.enum(FIELD_TYPES),
    translatable: z.boolean(),
    required: z.boolean(),
    /** Hidden fields are kept (no data loss) but never rendered in exports. */
    visible: z.boolean(),
    role: z.enum(FIELD_ROLES).optional(),
    /** Value given to new items. Validated against the field type at runtime. */
    defaultValue: freeValueSchema.optional(),
    /** `select` only. */
    options: z.array(selectOptionSchema).max(MAX_SELECT_OPTIONS).optional(),
    /** `rating` only (default 5). */
    max: z.number().int().min(1).max(10).optional(),
  })
  .superRefine((field, ctx) => {
    if (field.translatable && !TRANSLATABLE_FIELD_TYPES.includes(field.type)) {
      ctx.addIssue({
        code: 'custom',
        path: ['translatable'],
        message: `Type "${field.type}" cannot be translatable`,
        params: ruleProblem('notTranslatable', { value: field.type }),
      });
    }
    if (field.type === 'select' && (field.options === undefined || field.options.length === 0)) {
      ctx.addIssue({
        code: 'custom',
        path: ['options'],
        message: 'Select fields need at least one option',
        params: ruleProblem('noOptions'),
      });
    }
  });
export type FieldDefinition = z.infer<typeof fieldDefinitionSchema>;

// ---------------------------------------------------------------- sections

export const SECTION_TYPES = ['text', 'list', 'entries', 'ratedList', 'tags', 'keyValue', 'links'] as const;
export type SectionType = (typeof SECTION_TYPES)[number];

/** Well-known section roles. Themes use them for placement (e.g. sidebar); any other slug is a custom section. */
export const KNOWN_SECTION_ROLES = [
  'summary',
  'skills',
  'languages',
  'experience',
  'earlierExperience',
  'education',
  'certifications',
  'achievements',
] as const;

export const sectionItemSchema = z.strictObject({
  id: idSchema,
  visible: z.boolean(),
  /** fieldId → value. The shape of each value depends on its field definition. */
  values: z.record(z.string(), freeValueSchema),
});
export type SectionItem = z.infer<typeof sectionItemSchema>;

export const sectionSchema = z
  .strictObject({
    id: idSchema,
    title: localizedTextSchema,
    type: z.enum(SECTION_TYPES),
    role: z
      .string()
      .regex(/^[a-zA-Z][a-zA-Z0-9-]*$/)
      .optional(),
    /** Visible by default (variants can override in Phase 5). */
    visible: z.boolean(),
    /** `auto`: by end date desc, then start date desc. `manual`: array order. */
    sortMode: z.enum(['auto', 'manual']),
    fields: z.array(fieldDefinitionSchema).min(1).max(MAX_SECTION_FIELDS),
    items: z.array(sectionItemSchema).max(MAX_SECTION_ITEMS),
    /** Optional closing line, e.g. "Also: WebdriverIO, Cucumber…". */
    footnote: localizedTextSchema.optional(),
  })
  .superRefine((section, ctx) => {
    const fieldIds = new Set<string>();
    section.fields.forEach((f, i) => {
      if (fieldIds.has(f.id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['fields', i, 'id'],
          message: `Duplicate field id "${f.id}"`,
          params: ruleProblem('duplicate', { value: f.id }),
        });
      }
      fieldIds.add(f.id);
    });
    const itemIds = new Set<string>();
    section.items.forEach((item, i) => {
      if (itemIds.has(item.id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['items', i, 'id'],
          message: `Duplicate item id "${item.id}"`,
          params: ruleProblem('duplicate', { value: item.id }),
        });
      }
      itemIds.add(item.id);
    });
    if (section.type === 'ratedList' && !section.fields.some((f) => f.type === 'rating')) {
      ctx.addIssue({
        code: 'custom',
        path: ['fields'],
        message: 'A ratedList section needs a rating field',
        params: ruleProblem('needsField', { value: 'rating' }),
      });
    }
    if (section.type === 'links' && !section.fields.some((f) => f.type === 'url')) {
      ctx.addIssue({
        code: 'custom',
        path: ['fields'],
        message: 'A links section needs a url field',
        params: ruleProblem('needsField', { value: 'url' }),
      });
    }
  });
export type Section = z.infer<typeof sectionSchema>;

// ---------------------------------------------------------------- profile & metadata

export const profileLinkSchema = z.strictObject({
  id: idSchema,
  label: z.string(),
  url: z.string(),
});

export const profileSchema = z.strictObject({
  name: z.string(),
  headline: localizedTextSchema,
  location: localizedTextSchema,
  phone: z.string(),
  email: z.string(),
  links: z.array(profileLinkSchema).max(MAX_SECTION_ITEMS),
});
export type Profile = z.infer<typeof profileSchema>;

/** File formats that carry document properties. */
export const METADATA_FORMATS = ['pdf', 'docx'] as const;
export type MetadataFormat = (typeof METADATA_FORMATS)[number];

export const customPropertySchema = z.strictObject({
  id: idSchema,
  key: z.string().min(1),
  /** Plain text, or text per language. */
  value: z.union([z.string(), localizedTextSchema]),
  /** Formats the property is written to (default: all). */
  formats: z.array(z.enum(METADATA_FORMATS)).optional(),
});
export type CustomProperty = z.infer<typeof customPropertySchema>;

export const documentMetadataSchema = z.strictObject({
  title: localizedTextSchema,
  subject: localizedTextSchema,
  author: z.string(),
  keywords: localizedListSchema,
  description: localizedTextSchema,
  customProperties: z.array(customPropertySchema).max(MAX_SECTION_ITEMS),
});

export const ratingLevelSchema = z.strictObject({
  id: idSchema,
  min: z.number().min(0).max(5),
  label: localizedTextSchema,
});

// ---------------------------------------------------------------- variants

export const RATING_STYLES = ['stars', 'dots', 'bars', 'icon', 'text', 'hidden'] as const;
export type RatingStyle = (typeof RATING_STYLES)[number];

export const PAGE_SIZES = ['A4', 'Letter'] as const;
export type PageSize = (typeof PAGE_SIZES)[number];

export const sectionOverrideSchema = z.strictObject({
  visible: z.boolean().optional(),
  /** Replaces the section title in this variant. */
  title: localizedTextSchema.optional(),
  /** itemId → visible. */
  items: z.record(z.string(), z.boolean()).optional(),
  /** Keep at most N bullets per item. */
  maxBullets: z.number().int().min(0).max(50).optional(),
  /** Hide dated items that ENDED before this year (current items are always kept). */
  hideEndedBefore: z.number().int().min(1900).max(2200).optional(),
});
export type SectionOverride = z.infer<typeof sectionOverrideSchema>;

export const textOverrideSchema = z.strictObject({
  sectionId: z.string(),
  itemId: z.string(),
  fieldId: z.string(),
  value: localizedTextSchema,
});
export type TextOverride = z.infer<typeof textOverrideSchema>;

/**
 * Document properties of a variant, per language. Each value replaces the automatic proposal and may
 * contain placeholders ({nombre}, {titular}, {puesto_objetivo}, {idioma}, {fecha}); removing a value
 * resets that field to the proposal.
 */
export const variantMetadataSchema = z.strictObject({
  title: localizedTextSchema.optional(),
  subject: localizedTextSchema.optional(),
  author: z.string().optional(),
  keywords: localizedListSchema.optional(),
  description: localizedTextSchema.optional(),
  category: localizedTextSchema.optional(),
  /** Replaces the document's custom properties in this variant when present. */
  customProperties: z.array(customPropertySchema).max(MAX_SECTION_ITEMS).optional(),
  /** Privacy: do not write the generator's name (PDF Creator/Producer/XMP tool, DOCX Application). */
  omitGenerator: z.boolean().optional(),
});
export type VariantMetadata = z.infer<typeof variantMetadataSchema>;

export const variantSchema = z.strictObject({
  id: idSchema,
  name: z.string().min(1).max(80),
  locale: localeCodeSchema,
  themeId: idSchema,
  pageSize: z.enum(PAGE_SIZES),
  /** Overrides the theme's rating style. */
  ratingStyle: z.enum(RATING_STYLES).optional(),
  /** Icon id for the `icon` rating style (ADR 0024); without it the theme's icon is used. */
  ratingIcon: idSchema.optional(),
  /** Section ids in display order; sections not listed keep their document order after these. */
  sectionOrder: z.array(z.string()).max(1000).optional(),
  sections: z.record(z.string(), sectionOverrideSchema).optional(),
  textOverrides: z.array(textOverrideSchema).max(MAX_TEXT_OVERRIDES).optional(),
  filenameTemplate: z.string().max(200).optional(),
  /** Target position for this application ({puesto_objetivo} in metadata templates). */
  targetRole: localizedTextSchema.optional(),
  metadata: variantMetadataSchema.optional(),
});
export type Variant = z.infer<typeof variantSchema>;

// ---------------------------------------------------------------- document

export const cvDocumentSchema = z
  .strictObject({
    schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
    locales: z.strictObject({
      available: z.array(localeCodeSchema).min(1).max(MAX_LOCALES),
      default: localeCodeSchema,
    }),
    profile: profileSchema,
    metadata: documentMetadataSchema,
    /** Text labels for the "text" rating style (editable, translatable thresholds). */
    ratingLevels: z.array(ratingLevelSchema).min(1).max(MAX_RATING_LEVELS),
    sections: z.array(sectionSchema).max(MAX_SECTIONS),
    /** Application profiles built from the same data (at least one). */
    variants: z.array(variantSchema).min(1).max(MAX_VARIANTS),
  })
  .superRefine((doc, ctx) => {
    const sum = (counts: readonly number[]) => counts.reduce((total, count) => total + count, 0);
    /** Points at the section that has the most: the one to look at. */
    const tooMany = (problem: 'tooManyItems' | 'tooManyValues', counts: readonly number[], max: number) => {
      const here = counts.reduce((most, count) => Math.max(most, count), 0);
      ctx.addIssue({
        code: 'custom',
        path: ['sections', counts.indexOf(here)],
        message: `More than ${String(max)} ${problem === 'tooManyItems' ? 'items' : 'values'}`,
        params: ruleProblem(problem, { count: sum(counts), max, here }),
      });
    };
    const items = doc.sections.map((s) => s.items.length);
    if (sum(items) > MAX_DOCUMENT_ITEMS) {
      tooMany('tooManyItems', items, MAX_DOCUMENT_ITEMS);
    } else {
      const values = doc.sections.map((s) => countValues(s, MAX_DOCUMENT_VALUES));
      if (sum(values) > MAX_DOCUMENT_VALUES) tooMany('tooManyValues', values, MAX_DOCUMENT_VALUES);
    }
    const variantIds = new Set<string>();
    doc.variants.forEach((v, i) => {
      if (variantIds.has(v.id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['variants', i, 'id'],
          message: `Duplicate variant id "${v.id}"`,
          params: ruleProblem('duplicate', { value: v.id }),
        });
      }
      variantIds.add(v.id);
    });
    const available = doc.locales.available;
    if (new Set(available).size !== available.length) {
      const twice = available.findIndex((locale, i) => available.indexOf(locale) !== i);
      ctx.addIssue({
        code: 'custom',
        path: ['locales', 'available', twice],
        message: 'Duplicate locale',
        params: ruleProblem('duplicate', { value: available[twice] ?? '' }),
      });
    }
    if (!available.includes(doc.locales.default)) {
      ctx.addIssue({
        code: 'custom',
        path: ['locales', 'default'],
        message: 'Default locale is not available',
        params: ruleProblem('defaultLocale', { value: doc.locales.default }),
      });
    }
    const sectionIds = new Set<string>();
    doc.sections.forEach((s, i) => {
      if (sectionIds.has(s.id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['sections', i, 'id'],
          message: `Duplicate section id "${s.id}"`,
          params: ruleProblem('duplicate', { value: s.id }),
        });
      }
      sectionIds.add(s.id);
    });
  });
export type CvDocument = z.infer<typeof cvDocumentSchema>;

/** Largest document, serialized, that the app imports or accepts over IPC (5 MB: far more than any CV). */
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;

/** Bytes of `value` written as the app writes its files: indented, with a line break at the end. */
export function documentSize(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value, null, 2)).length + 1;
}

/** True when `value`, saved, is no larger than a file the app imports may be. */
export function withinDocumentSize(value: unknown): boolean {
  return documentSize(value) <= MAX_DOCUMENT_BYTES;
}

export const TOO_LARGE_MESSAGE = `The document is larger than ${String(MAX_DOCUMENT_BYTES)} bytes`;

/**
 * A document as it crosses IPC: the schema plus a size limit, so a page cannot make main hold and write any amount
 * (SA-20261223-11). `parseDocument` applies the same limit, so whatever is saved can be loaded again (SA-20261223-26).
 */
export const cvDocumentPayloadSchema = cvDocumentSchema.refine(withinDocumentSize, {
  error: TOO_LARGE_MESSAGE,
});

/** A variant as it crosses IPC on its own, with the same size limit (SA-20261223-32). */
export const variantPayloadSchema = variantSchema.refine(withinDocumentSize, { error: TOO_LARGE_MESSAGE });
