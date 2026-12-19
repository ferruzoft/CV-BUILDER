/**
 * Automatic metadata proposal for one language: uses the document's metadata when present and
 * derives sensible values from the CV otherwise. Phase 5 adds per-variant editing on top.
 */
import { isFilled, textWithFallback, type LocaleCode } from '../i18n/locales';
import type { CvDocument } from '../model/schema';
import type { ResolvedMetadata } from '../resolver/types';

const DESCRIPTION_MAX = 300;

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
    customProperties: doc.metadata.customProperties
      .map((p) => ({ key: p.key.trim(), value: typeof p.value === 'string' ? p.value : t(p.value) }))
      .filter((p) => isFilled(p.key) && isFilled(p.value)),
  };
}
