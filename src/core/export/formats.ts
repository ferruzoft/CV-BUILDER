import type { LocalizedText } from '../i18n/locales';
import type { Theme } from '../themes/manifest';
import type { ResolveOptions } from '../resolver/resolve';

export const EXPORT_FORMATS = ['pdf', 'docx', 'html', 'md', 'txt', 'json', 'jsonresume'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export const FORMAT_EXTENSION: Record<ExportFormat, string> = {
  pdf: 'pdf',
  docx: 'docx',
  html: 'html',
  md: 'md',
  txt: 'txt',
  json: 'json',
  jsonresume: 'json',
};

export const FORMAT_MIME: Record<ExportFormat, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  html: 'text/html',
  md: 'text/markdown',
  txt: 'text/plain',
  json: 'application/json',
  jsonresume: 'application/json',
};

/** Resolver options derived from a theme: its rating style and heading aliases by role. */
export function themeResolveOptions(theme: Theme): ResolveOptions {
  const titleAliases: Record<string, LocalizedText> = {};
  for (const [role, style] of Object.entries(theme.manifest.sections)) {
    if (style.titleAlias) titleAliases[role] = style.titleAlias;
  }
  return {
    themeRatingStyle: theme.manifest.ratingStyle,
    ...(theme.manifest.ratingIcon !== undefined ? { themeRatingIcon: theme.manifest.ratingIcon } : {}),
    titleAliases,
  };
}
