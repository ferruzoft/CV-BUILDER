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

/** What a message can fill in: words of the file, numbers, or the name of a kind of value. */
export type ProblemParams = Record<string, string | number>;

/** `params` of an issue raised by a rule of ours in the schema: the code, and what its message needs. */
export function ruleProblem(problem: ProblemCode, params: ProblemParams = {}): Record<string, unknown> {
  return { problem, ...params };
}
