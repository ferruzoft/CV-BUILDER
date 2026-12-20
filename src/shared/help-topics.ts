/**
 * Help tips next to technical terms (ADR 0023): every topic has `help.<topic>` in each interface language.
 * Dependency-free so unit tests can check the translations.
 */
export const HELP_TOPICS = [
  'parser',
  'ats',
  'atsText',
  'cvBuilderJson',
  'jsonResume',
  'filenameTemplate',
  'metadata',
  'contentLanguage',
  'targetRole',
  'offer',
  'fonts',
  'backups',
  'projectZip',
] as const;
export type HelpTopic = (typeof HELP_TOPICS)[number];
