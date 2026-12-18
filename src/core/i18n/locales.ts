import { omitKey } from '../util/object';

/**
 * Content locales (languages of the CV itself) and localized values.
 * Not to be confused with the UI language of the app (renderer i18n).
 */

/** BCP-47-like code: `en`, `es`, `pt`, `pt-BR`, `zh-Hant`… */
export const LOCALE_CODE_PATTERN = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;

export type LocaleCode = string;

/** A user-visible text in several languages: `{ en: "…", es: "…", pt: "…" }`. Missing key = not translated. */
export type LocalizedText = Record<LocaleCode, string>;

/** A list of strings per language, e.g. translated keywords: `{ en: ["QA"], es: ["QA"] }`. */
export type LocalizedList = Record<LocaleCode, string[]>;

export function isLocaleCode(value: string): boolean {
  return LOCALE_CODE_PATTERN.test(value);
}

export function isFilled(text: string | undefined | null): text is string {
  return typeof text === 'string' && text.trim() !== '';
}

/** Returns the text in `locale`, or '' when it is missing. Never falls back silently. */
export function textIn(value: LocalizedText | undefined, locale: LocaleCode): string {
  return value?.[locale] ?? '';
}

/**
 * Returns the text in `locale`, falling back to `fallback` (usually the default locale)
 * and then to any filled locale. Used for UI labels, not for CV output.
 */
export function textWithFallback(
  value: LocalizedText | undefined,
  locale: LocaleCode,
  fallback?: LocaleCode,
): string {
  if (!value) return '';
  const own = value[locale];
  if (isFilled(own)) return own;
  if (fallback !== undefined) {
    const fb = value[fallback];
    if (isFilled(fb)) return fb;
  }
  return Object.values(value).find(isFilled) ?? '';
}

/** Immutable update. Empty text removes the key, so files never accumulate `""` entries. */
export function withText(value: LocalizedText | undefined, locale: LocaleCode, text: string): LocalizedText {
  if (text === '') return omitKey(value ?? {}, locale);
  return { ...value, [locale]: text };
}

/** Builds a LocalizedText with the same text for every locale (for language-neutral seed data). */
export function sameInAll(locales: readonly LocaleCode[], text: string): LocalizedText {
  return Object.fromEntries(locales.map((l) => [l, text]));
}
