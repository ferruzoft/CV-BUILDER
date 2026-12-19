/**
 * v2 → v3: variants move into the document. Every v2 project gets one variant, "General", in its
 * default language with the default theme; everything else in the document is unchanged.
 */
import { defaultVariant } from '../variants/schema';

export function migrateV2ToV3(input: unknown): { ok: true; value: unknown } | { ok: false; message: string } {
  if (typeof input !== 'object' || input === null) return { ok: false, message: 'Not a v2 document.' };
  const doc = input as { locales?: { default?: unknown }; variants?: unknown };
  const locale = typeof doc.locales?.default === 'string' ? doc.locales.default : 'en';
  return {
    ok: true,
    value: {
      ...doc,
      schemaVersion: 3,
      variants:
        Array.isArray(doc.variants) && doc.variants.length > 0 ? doc.variants : [defaultVariant(locale)],
    },
  };
}
