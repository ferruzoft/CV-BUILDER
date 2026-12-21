/**
 * CV readiness (backlog item 21, ADR 0029): one figure from 0 to 100 % for a variant in one language, made of
 * plain criteria with fixed weights — what the CV contains (contact, headline, summary, dated experience,
 * education, skills, translations) and the ATS review's checks that can be known without the exported file.
 *
 * Deliberately not called an "ATS score": no tool can know how a particular company's system reads a CV. The
 * score never blocks anything; each missing point says how to get it and how much it adds.
 *
 * Pure: it reads the document (to tell "hidden in this variant" from "missing"), the resolved CV, the theme and,
 * when a preview has been printed, its page count.
 */
import { runAtsChecks, type AtsFinding, type AtsRuleId } from '../ats/rules';
import type { CvDocument, Variant } from '../model/schema';
import type { ResolvedCv, ResolvedItem, ResolvedSection } from '../resolver/types';
import type { ThemeManifest } from '../themes/manifest';

export const READINESS_CRITERIA = [
  // What the CV says (65 %).
  'name',
  'email',
  'phone',
  'headline',
  'summary',
  'experience',
  'experienceDetails',
  'education',
  'skills',
  'translations',
  // How it is laid out, from the ATS review (35 %).
  'headings',
  'dateFormats',
  'links',
  'hiddenText',
  'columns',
  'ratingsAsText',
  'pageCount',
] as const;
export type ReadinessCriterionId = (typeof READINESS_CRITERIA)[number];

/** Weights add up to 100. Listed in the manual, so the figure is never a mystery. */
export const READINESS_WEIGHTS: Record<ReadinessCriterionId, number> = {
  name: 5,
  email: 5,
  phone: 5,
  headline: 5,
  summary: 10,
  experience: 10,
  experienceDetails: 5,
  education: 5,
  skills: 5,
  translations: 10,
  headings: 5,
  dateFormats: 5,
  links: 5,
  hiddenText: 5,
  columns: 4,
  ratingsAsText: 3,
  pageCount: 8,
};

export const READINESS_GROUP: Record<ReadinessCriterionId, 'content' | 'format'> = {
  name: 'content',
  email: 'content',
  phone: 'content',
  headline: 'content',
  summary: 'content',
  experience: 'content',
  experienceDetails: 'content',
  education: 'content',
  skills: 'content',
  translations: 'content',
  headings: 'format',
  dateFormats: 'format',
  links: 'format',
  hiddenText: 'format',
  columns: 'format',
  ratingsAsText: 'format',
  pageCount: 'format',
};

/** Milestones celebrated the first time they are reached. */
export const READINESS_MILESTONES = [50, 80, 100] as const;
export type ReadinessMilestone = (typeof READINESS_MILESTONES)[number];

/** Recommended maximum pages, as in the ATS review. */
export const DEFAULT_MAX_PAGES = 2;

/**
 * - `done` / `todo`: counted.
 * - `notApplicable`: left out of the figure (this variant hides that part, nothing to translate, no links…).
 * - `pending`: not known yet (the page count, until a preview has been printed); left out too.
 */
export type ReadinessStatus = 'done' | 'todo' | 'notApplicable' | 'pending';

/** Where the fix is. The interface turns it into navigation. */
export type ReadinessFix =
  | { kind: 'profile'; field: 'name' | 'email' | 'phone' | 'headline' | 'links' }
  | { kind: 'section'; sectionId: string; itemId?: string; fieldId?: string }
  | { kind: 'addSection'; role: 'summary' | 'experience' | 'education' | 'skills' }
  | { kind: 'translations' }
  | { kind: 'screen'; screen: 'variants' | 'themes' };

export interface ReadinessCriterion {
  id: ReadinessCriterionId;
  group: 'content' | 'format';
  weight: number;
  status: ReadinessStatus;
  /**
   * Message key suffix: the interface shows `readiness.criteria.<id>.<reason>` (e.g. `missing`, `hidden`,
   * `tooMany`). `done` criteria use `done`.
   */
  reason: string;
  /** Values for the message (headings, links, a page count…). */
  details?: string[];
  count?: number;
  /** Percentage points this criterion adds when done, out of the criteria that count. */
  gain: number;
  fix?: ReadinessFix;
}

export interface Readiness {
  /** The language measured. */
  locale: string;
  /** 0–100, rounded. */
  percent: number;
  criteria: ReadinessCriterion[];
  /** `todo` criteria, biggest gain first (then in list order). */
  next: ReadinessCriterion[];
}

export interface ReadinessInput {
  doc: CvDocument;
  /** The variant, already in the language to measure. */
  variant: Variant;
  cv: ResolvedCv;
  theme: ThemeManifest;
  /** Pages of the last preview printed for this variant and language; undefined while unknown. */
  pageCount?: number;
  maxPages?: number;
}

type Draft = Omit<ReadinessCriterion, 'group' | 'weight' | 'gain'>;

const nonEmpty = (text: string | undefined): boolean => (text ?? '').trim() !== '';

function itemHasText(item: ResolvedItem): boolean {
  return (
    nonEmpty(item.title) ||
    nonEmpty(item.body) ||
    item.bullets.some(nonEmpty) ||
    item.tags.some((t) => t.values.some(nonEmpty)) ||
    item.fields.some((f) => nonEmpty(f.text))
  );
}

const EXPERIENCE_ROLES = ['experience', 'earlierExperience'];

function sectionsWithRole(cv: ResolvedCv, roles: string[]): ResolvedSection[] {
  return cv.sections.filter((s) => roles.includes(s.role));
}

/**
 * A section with this role that is not shown although it is not simply empty: hidden by the variant, unticked in
 * the editor's section list (the document), or with every item filtered out. `where` says where to undo it.
 */
function hiddenSection(
  input: ReadinessInput,
  roles: string[],
): { sectionId: string; where: 'variant' | 'document' } | undefined {
  const shown = new Set(input.cv.sections.map((s) => s.id));
  for (const s of input.doc.sections) {
    if (!roles.includes(s.role ?? '') || shown.has(s.id)) continue;
    const override = input.variant.sections?.[s.id];
    if (!(override?.visible ?? s.visible))
      return { sectionId: s.id, where: override?.visible === false ? 'variant' : 'document' };
    // Shown, but nothing in it survives (items hidden, or ended before the variant's year).
    if (s.items.length > 0) return { sectionId: s.id, where: override ? 'variant' : 'document' };
  }
  return undefined;
}

/** A section with this role that exists in the document (hidden there, or empty), to send the user to it. */
function documentSection(input: ReadinessInput, roles: string[]): string | undefined {
  return input.doc.sections.find((s) => roles.includes(s.role ?? ''))?.id;
}

function profileCriterion(id: 'name' | 'email' | 'phone' | 'headline', value: string): Draft {
  return nonEmpty(value)
    ? { id, status: 'done', reason: 'done' }
    : { id, status: 'todo', reason: 'missing', fix: { kind: 'profile', field: id } };
}

/**
 * A section the CV should have (summary, education, skills): done when it shows at least one item with text;
 * not applicable when it is hidden on purpose (by the variant or in the section list); otherwise "add it" or
 * "fill it".
 */
function sectionCriterion(
  input: ReadinessInput,
  id: 'summary' | 'education' | 'skills',
  role: 'summary' | 'education' | 'skills',
): Draft {
  const shown = sectionsWithRole(input.cv, [role]);
  if (shown.some((s) => s.items.some(itemHasText))) return { id, status: 'done', reason: 'done' };
  if (shown.length === 0 && hiddenSection(input, [role]))
    return { id, status: 'notApplicable', reason: 'hidden' };
  const existing = shown[0]?.id ?? documentSection(input, [role]);
  return existing === undefined
    ? { id, status: 'todo', reason: 'missing', fix: { kind: 'addSection', role } }
    : { id, status: 'todo', reason: 'empty', fix: { kind: 'section', sectionId: existing } };
}

/** The id of the section's field with this role, to put the cursor in it. */
function fieldWithRole(input: ReadinessInput, sectionId: string, role: string): { fieldId: string } | object {
  const field = input.doc.sections.find((s) => s.id === sectionId)?.fields.find((f) => f.role === role);
  return field ? { fieldId: field.id } : {};
}

/** At least one job with a title and a start date. Never "not applicable": a CV without experience is not ready. */
function experience(input: ReadinessInput): Draft {
  const shown = sectionsWithRole(input.cv, EXPERIENCE_ROLES);
  const jobs = shown.flatMap((s) => s.items.map((item) => ({ section: s, item })));
  const hasStart = (i: ResolvedItem) => nonEmpty(i.period?.start ?? '');
  if (jobs.some(({ item }) => nonEmpty(item.title) && hasStart(item)))
    return { id: 'experience', status: 'done', reason: 'done' };
  const hidden = shown.length === 0 ? hiddenSection(input, EXPERIENCE_ROLES) : undefined;
  if (hidden)
    return {
      id: 'experience',
      status: 'todo',
      ...(hidden.where === 'variant'
        ? { reason: 'hidden', fix: { kind: 'screen', screen: 'variants' } as const }
        : { reason: 'hiddenInDocument', fix: { kind: 'section', sectionId: hidden.sectionId } as const }),
    };
  // Dates but no title: the title is what is missing.
  const dated = jobs.find(({ item }) => hasStart(item));
  if (dated)
    return {
      id: 'experience',
      status: 'todo',
      reason: 'untitled',
      fix: {
        kind: 'section',
        sectionId: dated.section.id,
        itemId: dated.item.id,
        ...fieldWithRole(input, dated.section.id, 'title'),
      },
    };
  const existing = shown[0]?.id ?? documentSection(input, EXPERIENCE_ROLES);
  if (existing === undefined)
    return {
      id: 'experience',
      status: 'todo',
      reason: 'missing',
      fix: { kind: 'addSection', role: 'experience' },
    };
  const first = shown[0]?.items[0];
  return {
    id: 'experience',
    status: 'todo',
    reason: shown.some((s) => s.items.length > 0) ? 'undated' : 'empty',
    fix: {
      kind: 'section',
      sectionId: existing,
      ...(first ? { itemId: first.id, ...fieldWithRole(input, existing, 'period') } : {}),
    },
  };
}

/** The most recent job (the first one shown) says what was done: bullets or a description. */
function experienceDetails(input: ReadinessInput): Draft {
  const section =
    sectionsWithRole(input.cv, ['experience'])[0] ?? sectionsWithRole(input.cv, EXPERIENCE_ROLES)[0];
  const latest = section?.items[0];
  if (!section || !latest)
    return { id: 'experienceDetails', status: 'notApplicable', reason: 'noExperience' };
  return latest.bullets.some(nonEmpty) || nonEmpty(latest.body)
    ? { id: 'experienceDetails', status: 'done', reason: 'done' }
    : {
        id: 'experienceDetails',
        status: 'todo',
        reason: 'missing',
        details: [latest.title],
        fix: {
          kind: 'section',
          sectionId: section.id,
          itemId: latest.id,
          ...fieldWithRole(input, section.id, 'bullets'),
        },
      };
}

function translations(input: ReadinessInput): Draft {
  if (input.cv.locale === input.doc.locales.default)
    return { id: 'translations', status: 'notApplicable', reason: 'defaultLanguage' };
  const n = input.cv.missingTranslations.length;
  return n === 0
    ? { id: 'translations', status: 'done', reason: 'done' }
    : { id: 'translations', status: 'todo', reason: 'missing', count: n, fix: { kind: 'translations' } };
}

function sectionTitled(cv: ResolvedCv, title: string | undefined): string | undefined {
  return cv.sections.find((s) => s.title === title)?.id;
}

/** Turns one of the ATS review's findings into a criterion (ok, and notes that are not problems, count as done). */
function fromAts(
  findings: Map<AtsRuleId, AtsFinding>,
  rule: AtsRuleId,
  id: ReadinessCriterionId,
  fix: (finding: AtsFinding) => ReadinessFix,
  todoWhenInfo = false,
): Draft {
  const finding = findings.get(rule);
  if (!finding) return { id, status: 'pending', reason: 'pending' };
  const todo =
    finding.severity === 'warning' ||
    finding.severity === 'error' ||
    (todoWhenInfo && finding.severity === 'info');
  return todo
    ? {
        id,
        status: 'todo',
        reason: finding.key,
        ...(finding.details ? { details: finding.details } : {}),
        ...(finding.count !== undefined ? { count: finding.count } : {}),
        fix: fix(finding),
      }
    : { id, status: 'done', reason: 'done' };
}

function anyLink(cv: ResolvedCv): boolean {
  return (
    cv.profile.links.length > 0 ||
    cv.sections
      .flatMap((s) => s.items)
      .some((i) => i.url !== undefined || i.details.some((d) => d.url !== undefined))
  );
}

function linkFix(cv: ResolvedCv, bad: string | undefined): ReadinessFix {
  if (cv.profile.links.some((l) => l.url === bad)) return { kind: 'profile', field: 'links' };
  for (const s of cv.sections)
    for (const i of s.items)
      if (i.url?.url === bad || i.details.some((d) => d.url?.url === bad))
        return { kind: 'section', sectionId: s.id, itemId: i.id };
  return { kind: 'profile', field: 'links' };
}

function pageCount(input: ReadinessInput): Draft {
  const max = input.maxPages ?? DEFAULT_MAX_PAGES;
  if (input.pageCount === undefined) return { id: 'pageCount', status: 'pending', reason: 'pending' };
  return input.pageCount <= max
    ? { id: 'pageCount', status: 'done', reason: 'done', count: input.pageCount }
    : {
        id: 'pageCount',
        status: 'todo',
        reason: 'tooMany',
        count: input.pageCount,
        details: [String(max)],
        fix: { kind: 'screen', screen: 'variants' },
      };
}

export function computeReadiness(input: ReadinessInput): Readiness {
  const { cv } = input;
  // The checks that need the exported file (reading order, embedded fonts) stay in Export → ATS review.
  const findings = new Map(runAtsChecks({ cv, theme: input.theme }).map((f) => [f.rule, f]));
  const rated = cv.sections.flatMap((s) => s.items).some((i) => i.rating);

  const partials: Draft[] = [
    profileCriterion('name', cv.profile.name),
    profileCriterion('email', cv.profile.email),
    profileCriterion('phone', cv.profile.phone),
    profileCriterion('headline', cv.profile.headline),
    sectionCriterion(input, 'summary', 'summary'),
    experience(input),
    experienceDetails(input),
    sectionCriterion(input, 'education', 'education'),
    sectionCriterion(input, 'skills', 'skills'),
    translations(input),
    fromAts(findings, 'headings', 'headings', (f) => {
      const sectionId = sectionTitled(cv, f.details?.[0]);
      return sectionId ? { kind: 'section', sectionId } : { kind: 'screen', screen: 'variants' };
    }),
    fromAts(findings, 'dateFormats', 'dateFormats', (f) => {
      const sectionId = sectionTitled(cv, f.details?.[0]);
      return sectionId ? { kind: 'section', sectionId } : { kind: 'screen', screen: 'variants' };
    }),
    anyLink(cv)
      ? fromAts(findings, 'links', 'links', (f) => linkFix(cv, f.details?.[0]))
      : { id: 'links', status: 'notApplicable', reason: 'none' },
    fromAts(findings, 'hiddenText', 'hiddenText', () => ({ kind: 'screen', screen: 'themes' })),
    fromAts(findings, 'columns', 'columns', () => ({ kind: 'screen', screen: 'themes' }), true),
    rated
      ? fromAts(
          findings,
          'textInImages',
          'ratingsAsText',
          () => ({ kind: 'screen', screen: 'variants' }),
          true,
        )
      : { id: 'ratingsAsText', status: 'notApplicable', reason: 'none' },
    pageCount(input),
  ];

  const counted = partials.filter((p) => p.status === 'done' || p.status === 'todo');
  const total = counted.reduce((n, p) => n + READINESS_WEIGHTS[p.id], 0);
  const earned = counted.filter((p) => p.status === 'done').reduce((n, p) => n + READINESS_WEIGHTS[p.id], 0);
  const criteria: ReadinessCriterion[] = partials.map((p) => ({
    ...p,
    group: READINESS_GROUP[p.id],
    weight: READINESS_WEIGHTS[p.id],
    gain:
      total > 0 && (p.status === 'done' || p.status === 'todo')
        ? Math.round((READINESS_WEIGHTS[p.id] * 100) / total)
        : 0,
  }));
  const next = criteria
    .map((c, order) => ({ c, order }))
    .filter(({ c }) => c.status === 'todo')
    .sort((a, b) => b.c.weight - a.c.weight || a.order - b.order)
    .map(({ c }) => c);
  // Rounding never shows 100 % while something is left to do.
  const raw = total > 0 ? (earned * 100) / total : 0;
  const percent = next.length > 0 ? Math.min(99, Math.round(raw)) : total > 0 ? 100 : 0;
  return { locale: cv.locale, percent, criteria, next };
}

/**
 * The milestone to celebrate now, if any: one higher than the highest already celebrated (`null` while that is
 * unknown), and only on a figure that can be trusted — nothing still unknown, and the length measured on this
 * very document (`fresh`), or a CV that just grew a page could be celebrated at 100 % a moment too early.
 */
export function milestoneToCelebrate(
  celebrated: number | null,
  readiness: Readiness,
  fresh: boolean,
): ReadinessMilestone | null {
  if (celebrated === null || !fresh || readiness.criteria.some((c) => c.status === 'pending')) return null;
  const reached = milestoneOf(readiness.percent);
  return reached !== 0 && reached > celebrated ? reached : null;
}

/** The highest milestone reached by this figure, or 0. */
export function milestoneOf(percent: number): ReadinessMilestone | 0 {
  let reached: ReadinessMilestone | 0 = 0;
  for (const m of READINESS_MILESTONES) if (percent >= m) reached = m;
  return reached;
}
