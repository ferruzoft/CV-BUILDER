/**
 * The RESOLVED model: exactly what will be shown, already translated, filtered, ordered and
 * formatted for one variant and one language. Every renderer (HTML/PDF, DOCX, Markdown, text,
 * JSON Resume) consumes this same model, so a content change shows up identically everywhere.
 */
import type { FieldRole, FieldType, SectionType } from '../model/schema';
import type { ResolvedRatingIcon } from '../rating/icon';
import type { PageSize, RatingStyle } from '../variants/schema';

export interface ResolvedLink {
  label: string;
  url: string;
  /** Without protocol and `www.`: `linkedin.com/in/someone`. */
  display: string;
  /** Only https: and mailto: links are rendered as hyperlinks. */
  safe: boolean;
}

export interface ResolvedProfile {
  name: string;
  headline: string;
  /** Headline split on ` · ` (theme B shows it on two lines). */
  headlineParts: string[];
  location: string;
  phone: string;
  email: string;
  links: ResolvedLink[];
}

export interface ResolvedRating {
  value: number;
  max: number;
  /** Text level label for the "text" style (e.g. "Expert"). */
  levelId: string;
  levelLabel: string;
}

export interface ResolvedField {
  id: string;
  type: FieldType;
  role: FieldRole | undefined;
  label: string;
  /** Display text (dates formatted, select option label, list joined). */
  text: string;
  /** For `list` and `tags`. */
  list?: string[];
  rating?: ResolvedRating;
  url?: ResolvedLink;
}

export interface ResolvedItem {
  id: string;
  /** Visible, non-empty fields in definition order. */
  fields: ResolvedField[];
  /** Convenience accessors by role (first field with that role). */
  title: string;
  shortTitle: string;
  subtitle: string;
  organization: string;
  location: string;
  /** Formatted period or single date. */
  dates: string;
  /** Raw values (yyyy / yyyy-mm; end null = current) for structured exports such as JSON Resume. */
  period: { start: string | null; end: string | null } | undefined;
  date: string | undefined;
  body: string;
  bullets: string[];
  /** Tag fields with their label, e.g. { label: "Stack", values: [...] }. */
  tags: { label: string; values: string[] }[];
  level: string;
  status: string;
  rating: ResolvedRating | undefined;
  url: ResolvedLink | undefined;
  /** Remaining fields (role `detail`, `label`, `subtitle`… or no role) for generic layouts. */
  details: ResolvedField[];
}

export interface ResolvedSection {
  id: string;
  role: string;
  type: SectionType;
  title: string;
  footnote: string;
  items: ResolvedItem[];
}

export interface ResolvedMetadata {
  title: string;
  subject: string;
  author: string;
  keywords: string[];
  description: string;
  /** Document category (DOCX core property `cp:category`). */
  category: string;
  language: string;
  /** Creator/Producer/Application value; '' when the variant omits the generator (privacy). */
  generator: string;
  /** With the formats each property is written to. */
  customProperties: { key: string; value: string; formats: ('pdf' | 'docx')[] }[];
}

export interface MissingTranslation {
  /** Human-readable location, e.g. "experience › northwind-current › role". */
  where: string;
  /** The locale used instead. */
  fallback: string;
}

export interface ResolvedCv {
  locale: string;
  pageSize: PageSize;
  /** Never `icon` without `ratingIcon`: a missing icon falls back to stars. */
  ratingStyle: RatingStyle;
  /** The icon of the `icon` rating style, with its unit name in this language. */
  ratingIcon?: ResolvedRatingIcon;
  themeId: string;
  profile: ResolvedProfile;
  sections: ResolvedSection[];
  metadata: ResolvedMetadata;
  labels: { present: string };
  /** Texts that were missing in `locale` and fell back to the default locale. */
  missingTranslations: MissingTranslation[];
}
