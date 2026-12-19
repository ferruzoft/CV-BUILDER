import { sectionPresets, STANDARD_SECTION_ORDER } from '../model/presets';
import { CURRENT_SCHEMA_VERSION, type CvDocument } from '../model/schema';
import { DEFAULT_RATING_LEVELS } from '../rating/rating';
import { defaultVariant } from '../variants/schema';

/** A blank CV with the standard sections and no content. */
export function createEmptyDocument(
  locales: readonly string[] = ['en', 'es', 'pt'],
  defaultLocale: string = locales[0] ?? 'en',
): CvDocument {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    locales: { available: [...locales], default: defaultLocale },
    profile: { name: '', headline: {}, location: {}, phone: '', email: '', links: [] },
    metadata: { title: {}, subject: {}, author: '', keywords: {}, description: {}, customProperties: [] },
    ratingLevels: DEFAULT_RATING_LEVELS.map((l) => ({ ...l, label: { ...l.label } })),
    sections: STANDARD_SECTION_ORDER.map((id) => sectionPresets[id]()),
    variants: [defaultVariant(defaultLocale)],
  };
}
