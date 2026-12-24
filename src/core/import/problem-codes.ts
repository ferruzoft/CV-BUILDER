/** Kinds of problem an imported file can have (ADR 0040). Each one has its own message in every interface language. */
export const PROBLEM_CODES = [
  // The text is not JSON.
  'encoding',
  'textBefore',
  'textAfter',
  'truncated',
  'extraComma',
  'missingComma',
  'innerQuote',
  'quotes',
  'comment',
  'lineBreak',
  'tab',
  'backslash',
  'syntax',
  // It is JSON, but not a project.
  'version',
  'newerVersion',
  'missing',
  'type',
  'whole',
  'perLanguage',
  'listPerLanguage',
  'date',
  'endDate',
  'id',
  'locale',
  'option',
  'unknownKey',
  'empty',
  'tooLong',
  'tooHigh',
  'tooLow',
  'duplicate',
  'defaultLocale',
  'notTranslatable',
  'noOptions',
  'needsField',
  // More than the app takes (ADR 0035).
  'tooFew',
  'tooMany',
  'tooManyLanguages',
  'tooManyItems',
  'tooManyValues',
  'tooDeep',
  'tooLarge',
  'tooLargeHere',
  'other',
] as const;
export type ProblemCode = (typeof PROBLEM_CODES)[number];

/**
 * A value of an accepted file that could not be read: a date, all of it or all but the year, the level of a skill, the
 * language of a JSON Resume.
 */
export const UNREADABLE_CODES = ['date', 'year', 'level', 'language'] as const;
/**
 * Why something in an accepted file did not reach the CV (ADR 0042): a key the format does not have, one that looks like
 * another it has, one the app has no place for, a profile without its link, one written again further on, or its value
 * could not be read.
 */
export const LEFT_OUT_CODES = [
  'unknown',
  'similar',
  'unused',
  'noLink',
  'repeated',
  ...UNREADABLE_CODES,
] as const;
export type LeftOutCode = (typeof LEFT_OUT_CODES)[number];

/** What a message can fill in: words of the file, numbers, or the name of a kind of value. */
export type ProblemParams = Record<string, string | number>;

/** `params` of an issue raised by a rule of ours in the schema: the code, and what its message needs. */
export function ruleProblem(problem: ProblemCode, params: ProblemParams = {}): Record<string, unknown> {
  return { problem, ...params };
}
