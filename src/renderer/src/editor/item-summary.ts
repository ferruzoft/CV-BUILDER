import { asDateRange, formatDateRange, formatPartialDate } from '@core/dates/partial-date';
import { textWithFallback, type LocalizedText } from '@core/i18n/locales';
import { itemValue } from '@core/model/item-value';
import type { FieldDefinition, Section, SectionItem } from '@core/model/schema';

/** One-line summary of an item for its collapsed card: "Company · Role · Jun 2025 – Present". */
export function itemSummary(section: Section, item: SectionItem, locale: string, fallback: string): string {
  const byRole = (role: FieldDefinition['role']) => section.fields.find((f) => f.role === role);
  const text = (field: FieldDefinition | undefined): string => {
    if (!field) return '';
    const value = itemValue(item, field.id);
    if (typeof value === 'string') return value;
    if (typeof value === 'number') return String(value);
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      return textWithFallback(value as LocalizedText, locale, fallback);
    }
    return '';
  };

  const parts = [text(byRole('organization')), text(byRole('title')) || text(section.fields[0])].filter(
    (p, i, all) => p !== '' && all.indexOf(p) === i,
  );

  const period = byRole('period');
  const range = period ? asDateRange(itemValue(item, period.id)) : null;
  if (range) parts.push(formatDateRange(range, locale));
  else {
    const date = byRole('date');
    const value = date ? itemValue(item, date.id) : undefined;
    if (typeof value === 'string') parts.push(formatPartialDate(value, locale));
  }

  const rating = byRole('rating');
  const ratingValue = rating ? itemValue(item, rating.id) : undefined;
  if (typeof ratingValue === 'number') parts.push(`${ratingValue}/${rating?.max ?? 5}`);

  const summary = parts.join(' · ');
  return summary.length > 140 ? `${summary.slice(0, 137)}…` : summary;
}
