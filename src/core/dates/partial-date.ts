/**
 * Partial dates: `yyyy` (month unknown) or `yyyy-mm`.
 * Date ranges use `end: null` to mean "current / present".
 */
import type { LocaleCode } from '../i18n/locales';

export const PARTIAL_DATE_PATTERN = /^\d{4}(-(0[1-9]|1[0-2]))?$/;

export type PartialDate = string;

export interface DateRange {
  start: PartialDate | null;
  /** `null` = current (still ongoing). */
  end: PartialDate | null;
}

export interface ParsedDate {
  year: number;
  /** 1–12, or null when only the year is known. */
  month: number | null;
}

export function isPartialDate(value: string): boolean {
  return PARTIAL_DATE_PATTERN.test(value);
}

export function parsePartialDate(value: string): ParsedDate | null {
  if (!isPartialDate(value)) return null;
  const [y, m] = value.split('-');
  return { year: Number(y), month: m === undefined ? null : Number(m) };
}

/**
 * Comparable number. A year-only date sorts as the END of that year when used as
 * an end date and as the START of that year when used as a start date, so that
 * `2018` (end) sorts after `2018-03` and `2018` (start) before it.
 */
export function dateSortKey(value: PartialDate, as: 'start' | 'end'): number {
  const parsed = parsePartialDate(value);
  if (!parsed) return Number.NaN;
  const month = parsed.month ?? (as === 'end' ? 12 : 1);
  return parsed.year * 100 + month;
}

const MONTHS: Record<string, readonly string[]> = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  es: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'],
  pt: ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'],
};

const PRESENT: Record<string, string> = { en: 'Present', es: 'actualidad', pt: 'atual' };

export const RANGE_SEPARATOR = ' – ';

function baseLanguage(locale: LocaleCode): string {
  return locale.split('-')[0] ?? locale;
}

/** Short month name. Fixed tables for en/es/pt (stable across ICU versions); Intl for other locales. */
export function monthShortName(month: number, locale: LocaleCode): string {
  const table = MONTHS[baseLanguage(locale)];
  const fromTable = table?.[month - 1];
  if (fromTable !== undefined) return fromTable;
  const name = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' }).format(
    new Date(Date.UTC(2000, month - 1, 1)),
  );
  return name.replace(/\.$/, '');
}

/** `2025-06` → `Jun 2025` (en) / `jun 2025` (es, pt); `2014` → `2014`. Invalid input is returned as-is. */
export function formatPartialDate(value: PartialDate, locale: LocaleCode): string {
  const parsed = parsePartialDate(value);
  if (!parsed) return value;
  if (parsed.month === null) return String(parsed.year);
  return `${monthShortName(parsed.month, locale)} ${parsed.year}`;
}

export function presentLabel(locale: LocaleCode, overrides?: Record<LocaleCode, string>): string {
  return overrides?.[locale] ?? PRESENT[baseLanguage(locale)] ?? PRESENT.en ?? 'Present';
}

/** `Jun 2025 – Nov 2026`, `2014 – 2018`, `Jun 2025 – Present`. */
export function formatDateRange(
  range: DateRange,
  locale: LocaleCode,
  options?: { presentLabels?: Record<LocaleCode, string> },
): string {
  const end =
    range.end === null ? presentLabel(locale, options?.presentLabels) : formatPartialDate(range.end, locale);
  if (range.start === null) return end;
  return `${formatPartialDate(range.start, locale)}${RANGE_SEPARATOR}${end}`;
}

/** What the user typed in a date-range editor. */
export interface RangeDraft {
  start: PartialDate | null;
  end: PartialDate | null;
  current: boolean;
}

/**
 * Turns an editor draft into a stored range, or `'incomplete'` when it cannot be represented
 * yet: a start date without an end date that is not "current" (because `end: null` MEANS current).
 * Both empty and not current → `undefined` (not set).
 */
export function rangeFromDraft(draft: RangeDraft): DateRange | undefined | 'incomplete' {
  if (draft.current) return { start: draft.start, end: null };
  if (draft.end !== null) return { start: draft.start, end: draft.end };
  if (draft.start === null) return undefined;
  return 'incomplete';
}
