/**
 * Document properties for one variant and language:
 *
 *   automatic proposal (document data) ──▶ document metadata ──▶ variant overrides ──▶ placeholders expanded
 *
 * The automatic proposal uses the document's metadata when present and derives sensible values from the
 * CV otherwise. A variant can replace any field per language (with placeholders such as {nombre}); removing
 * the value resets it to the proposal.
 */
import { isFilled, textWithFallback, type LocaleCode } from '../i18n/locales';
import {
  METADATA_FORMATS,
  type CustomProperty,
  type CvDocument,
  type MetadataFormat,
  type Variant,
} from '../model/schema';
import type { ResolvedMetadata } from '../resolver/types';
import { clipText } from '../util/text';

/** Creator/Producer (PDF) and Application (DOCX) unless the variant omits it. */
export const GENERATOR_NAME = 'CV Builder';

const DESCRIPTION_MAX = 300;

/** Soft limits shown in the metadata panel (longer values are truncated by some tools and portals). */
export const METADATA_LIMITS = {
  title: 120,
  subject: 160,
  description: DESCRIPTION_MAX,
  keywords: 25,
  keywordsLength: 300,
  author: 100,
  category: 60,
} as const;

/** Default document category by language (DOCX `cp:category`). */
const CATEGORY: Record<string, string> = {
  en: 'Curriculum Vitae',
  es: 'Currículum vítae',
  pt: 'Currículo',
};

function clip(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(' ') > 0 ? cut.lastIndexOf(' ') : cut.length)}…`;
}

function propertyValue(p: CustomProperty, t: (v: Record<string, string>) => string): string {
  return typeof p.value === 'string' ? p.value : t(p.value);
}

function resolveProperties(
  props: readonly CustomProperty[],
  t: (v: Record<string, string>) => string,
): ResolvedMetadata['customProperties'] {
  return props
    .map((p) => ({
      key: p.key.trim(),
      value: propertyValue(p, t),
      formats: p.formats ? [...p.formats] : [...METADATA_FORMATS],
    }))
    .filter((p) => isFilled(p.key) && isFilled(p.value));
}

/** The automatic proposal for one language (document data only, no variant). */
export function proposeMetadata(doc: CvDocument, locale: LocaleCode): ResolvedMetadata {
  const fallback = doc.locales.default;
  const t = (value: Record<string, string> | undefined) => textWithFallback(value, locale, fallback);
  const name = doc.profile.name.trim();
  const headline = t(doc.profile.headline);

  const summarySection = doc.sections.find((s) => s.role === 'summary');
  const summaryValue = summarySection?.items[0]?.values.text;
  const summary =
    typeof summaryValue === 'object' && summaryValue !== null
      ? t(summaryValue as Record<string, string>)
      : '';

  const title = t(doc.metadata.title) || [name, headline, 'CV'].filter(isFilled).join(' – ');
  const keywords = doc.metadata.keywords[locale] ?? doc.metadata.keywords[fallback] ?? [];

  return {
    title,
    subject: t(doc.metadata.subject) || headline,
    author: doc.metadata.author.trim() || name,
    keywords: keywords.map((k) => k.trim()).filter(isFilled),
    description: t(doc.metadata.description) || clip(summary, DESCRIPTION_MAX),
    category: CATEGORY[locale.split('-')[0] ?? ''] ?? CATEGORY.en ?? '',
    language: locale,
    generator: GENERATOR_NAME,
    customProperties: resolveProperties(doc.metadata.customProperties, t),
  };
}

export interface PlaceholderContext {
  name: string;
  headline: string;
  targetRole: string;
  locale: string;
  /** yyyy-mm-dd */
  date: string;
}

/** A map and not an object, where `{constructor}` would find something too (SA-20261223-25). */
const PLACEHOLDERS = new Map<string, keyof PlaceholderContext>([
  ['nombre', 'name'],
  ['name', 'name'],
  ['titular', 'headline'],
  ['headline', 'headline'],
  ['puesto_objetivo', 'targetRole'],
  ['target_role', 'targetRole'],
  ['idioma', 'locale'],
  ['language', 'locale'],
  ['fecha', 'date'],
  ['date', 'date'],
]);

/** Placeholder names users can type (Spanish names first, as in the UI help). */
export const METADATA_PLACEHOLDERS = ['nombre', 'titular', 'puesto_objetivo', 'idioma', 'fecha'] as const;

/** Longest template, and longest result: a placeholder repeated many times multiplies its value (SA-20261223-25). */
const MAX_PROPERTY_LENGTH = 10_000;
/** Longest value put in place of a placeholder. */
const MAX_PLACEHOLDER_LENGTH = 500;

/** Replaces {placeholders}; unknown ones stay as typed so the user sees them in the preview. */
export function expandPlaceholders(text: string, ctx: PlaceholderContext): string {
  const expanded = clipText(text, MAX_PROPERTY_LENGTH)
    .replace(/\{([a-z_]+)\}/gi, (whole, key: string) => {
      const mapped = PLACEHOLDERS.get(key.toLowerCase());
      return mapped === undefined ? whole : clipText(ctx[mapped], MAX_PLACEHOLDER_LENGTH);
    })
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
  return clipText(expanded, MAX_PROPERTY_LENGTH);
}

function localDate(now: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${String(now.getFullYear())}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/**
 * Properties written to the files of a variant in one language: the proposal, then the variant's
 * values for that language, with placeholders expanded.
 */
export function variantMetadata(
  doc: CvDocument,
  variant: Variant,
  locale: LocaleCode,
  now: Date = new Date(),
): ResolvedMetadata {
  const base = proposeMetadata(doc, locale);
  const fallback = doc.locales.default;
  const t = (value: Record<string, string> | undefined) => textWithFallback(value, locale, fallback);
  const ctx: PlaceholderContext = {
    name: doc.profile.name.trim(),
    headline: t(doc.profile.headline),
    targetRole: t(variant.targetRole),
    locale,
    date: localDate(now),
  };
  const x = (text: string) => expandPlaceholders(text, ctx);
  const m = variant.metadata ?? {};
  const own = (value: Record<string, string> | undefined) => {
    const v = value?.[locale];
    return v !== undefined && isFilled(v) ? v : undefined;
  };
  const keywords = m.keywords?.[locale];
  return {
    title: x(own(m.title) ?? base.title),
    subject: x(own(m.subject) ?? base.subject),
    author: x(m.author !== undefined && isFilled(m.author) ? m.author : base.author),
    keywords: (keywords ?? base.keywords).map(x).filter(isFilled),
    description: x(own(m.description) ?? base.description),
    category: x(own(m.category) ?? base.category),
    language: locale,
    generator: m.omitGenerator ? '' : GENERATOR_NAME,
    customProperties: (m.customProperties
      ? resolveProperties(m.customProperties, t)
      : base.customProperties
    ).map((p) => ({ ...p, key: x(p.key), value: x(p.value) })),
  };
}

/** Custom properties written to one format. */
export function propertiesFor(
  meta: ResolvedMetadata,
  format: MetadataFormat,
): { key: string; value: string }[] {
  return meta.customProperties
    .filter((p) => p.formats.includes(format))
    .map(({ key, value }) => ({ key, value }));
}

export type MetadataField = 'title' | 'subject' | 'author' | 'keywords' | 'description' | 'category';

export interface MetadataWarning {
  field: MetadataField | `custom:${string}`;
  kind: 'empty' | 'tooLong' | 'duplicateKey';
  /** The limit for `tooLong`. */
  limit?: number;
}

/** Empty or too-long fields, for the indicators of the metadata panel. */
export function metadataWarnings(meta: ResolvedMetadata): MetadataWarning[] {
  const out: MetadataWarning[] = [];
  const check = (field: MetadataField, value: string, limit: number) => {
    if (!isFilled(value)) out.push({ field, kind: 'empty' });
    else if (value.length > limit) out.push({ field, kind: 'tooLong', limit });
  };
  check('title', meta.title, METADATA_LIMITS.title);
  check('subject', meta.subject, METADATA_LIMITS.subject);
  check('author', meta.author, METADATA_LIMITS.author);
  check('description', meta.description, METADATA_LIMITS.description);
  check('category', meta.category, METADATA_LIMITS.category);
  if (meta.keywords.length === 0) out.push({ field: 'keywords', kind: 'empty' });
  else if (
    meta.keywords.length > METADATA_LIMITS.keywords ||
    meta.keywords.join(', ').length > METADATA_LIMITS.keywordsLength
  ) {
    out.push({ field: 'keywords', kind: 'tooLong', limit: METADATA_LIMITS.keywords });
  }
  const seen = new Set<string>();
  for (const p of meta.customProperties) {
    const k = p.key.toLowerCase();
    if (seen.has(k)) out.push({ field: `custom:${p.key}`, kind: 'duplicateKey' });
    seen.add(k);
  }
  return out;
}
