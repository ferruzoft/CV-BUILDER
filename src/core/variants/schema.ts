/**
 * A VARIANT is an application profile built from the same data: language, theme, page size,
 * which sections/items are shown, limits and text overrides. It never modifies the base data.
 * Phase 2 uses it through the resolver; the variants UI and persistence arrive in Phase 5.
 */
import { z } from 'zod';
import { idSchema, localeCodeSchema, localizedTextSchema } from '../model/schema';

export const RATING_STYLES = ['stars', 'dots', 'bars', 'text', 'hidden'] as const;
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

export const variantSchema = z.strictObject({
  id: idSchema,
  name: z.string().min(1),
  locale: localeCodeSchema,
  themeId: idSchema,
  pageSize: z.enum(PAGE_SIZES),
  /** Overrides the theme's rating style. */
  ratingStyle: z.enum(RATING_STYLES).optional(),
  /** Section ids in display order; sections not listed keep their document order after these. */
  sectionOrder: z.array(z.string()).optional(),
  sections: z.record(z.string(), sectionOverrideSchema).optional(),
  textOverrides: z.array(textOverrideSchema).optional(),
  filenameTemplate: z.string().max(200).optional(),
});
export type Variant = z.infer<typeof variantSchema>;

export const DEFAULT_THEME_ID = 'minimal-ats';
export const DEFAULT_FILENAME_TEMPLATE = 'CV_{nombre}_{variante}_{idioma}.{ext}';

export function defaultVariant(
  locale: string,
  themeId = DEFAULT_THEME_ID,
  pageSize: PageSize = 'A4',
): Variant {
  return { id: 'default', name: 'default', locale, themeId, pageSize };
}
