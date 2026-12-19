/**
 * A VARIANT is an application profile built from the same data: language, theme, page size,
 * which sections/items are shown, limits, text overrides and document properties. It never modifies
 * the base data. Variants are stored in the document (schema v3); the schemas live in model/schema.ts
 * (the document embeds them) and are re-exported here.
 */
export {
  PAGE_SIZES,
  RATING_STYLES,
  sectionOverrideSchema,
  textOverrideSchema,
  variantMetadataSchema,
  variantSchema,
  type PageSize,
  type RatingStyle,
  type SectionOverride,
  type TextOverride,
  type Variant,
  type VariantMetadata,
} from '../model/schema';
import type { PageSize, Variant } from '../model/schema';

export const DEFAULT_THEME_ID = 'minimal-ats';
export const DEFAULT_FILENAME_TEMPLATE = 'CV_{nombre}_{variante}_{idioma}.{ext}';
export const DEFAULT_VARIANT_ID = 'general';

export function defaultVariant(
  locale: string,
  themeId = DEFAULT_THEME_ID,
  pageSize: PageSize = 'A4',
): Variant {
  return { id: DEFAULT_VARIANT_ID, name: 'General', locale, themeId, pageSize };
}

/** The variant to use for another language (export jobs pick variant × language). */
export function inLocale(variant: Variant, locale: string): Variant {
  return variant.locale === locale ? variant : { ...variant, locale };
}
