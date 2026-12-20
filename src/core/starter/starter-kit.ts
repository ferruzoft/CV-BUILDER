/**
 * The starter kit's example CV (backlog item 14, ADR 0023): one trilingual master (resources/starter-kit),
 * written for the user in their interface language plus a second one, so they see how a translation sits
 * next to the original without three languages at once. Pure: the caller reads the master file.
 */

export type StarterLanguage = 'en' | 'es' | 'pt';

/** The second language shown next to the chosen one. */
export function secondLanguage(language: StarterLanguage): StarterLanguage {
  return language === 'en' ? 'es' : 'en';
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Every value keyed only by language codes (`{ "en": …, "es": … }`) keeps just the `keep` languages. */
function filterLanguages(value: unknown, languages: ReadonlySet<string>, keep: readonly string[]): unknown {
  if (Array.isArray(value)) return value.map((v) => filterLanguages(v, languages, keep));
  if (!isPlainObject(value)) return value;
  const keys = Object.keys(value);
  if (keys.length > 0 && keys.every((k) => languages.has(k))) {
    return Object.fromEntries(keep.filter((k) => k in value).map((k) => [k, value[k]]));
  }
  return Object.fromEntries(keys.map((k) => [k, filterLanguages(value[k], languages, keep)]));
}

/** The example for `language`: that language as the main one, plus the second; the master's note removed. */
export function starterExample(
  master: Record<string, unknown>,
  language: StarterLanguage,
): Record<string, unknown> {
  const languages = new Set(Array.isArray(master.locales) ? master.locales.map(String) : []);
  const keep = [language, secondLanguage(language)];
  const rest = Object.fromEntries(Object.entries(master).filter(([key]) => key !== '$comment'));
  const filtered = filterLanguages(rest, languages, keep) as Record<string, unknown>;
  return { ...filtered, defaultLocale: language, locales: keep };
}
