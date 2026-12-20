/**
 * ATS checks: automatic rules that WARN (never block) about things that make applicant tracking
 * systems and AI screeners misread a CV. Pure: they look at the resolved CV, the theme and, when
 * available, facts read from the generated PDF (page count, embedded fonts, extracted text).
 *
 * Every rule always reports (also when it passes), so the panel is a checklist the user can trust.
 */
import { themeContrastIssues } from '../themes/contrast';
import type { ThemeManifest } from '../themes/manifest';
import type { ResolvedCv } from '../resolver/types';

export const ATS_RULES = [
  'readingOrder',
  'columns',
  'textInImages',
  'fontsEmbedded',
  'headings',
  'dateFormats',
  'contact',
  'pageCount',
  'links',
  'hiddenText',
  'translations',
] as const;
export type AtsRuleId = (typeof ATS_RULES)[number];

export type AtsSeverity = 'ok' | 'info' | 'warning' | 'error';

export interface AtsFinding {
  rule: AtsRuleId;
  severity: AtsSeverity;
  /** Message key suffix (the UI translates `ats.<rule>.<key>`), e.g. `ok`, `sidebar`. */
  key: string;
  /** Values for the message: names of headings, links, counts… */
  details?: string[];
  count?: number;
}

export interface PdfFacts {
  pageCount: number;
  /** null when it could not be determined. */
  fontsEmbedded: boolean | null;
  /** Text in content order, as a parser reads it (from pdf.js). */
  text?: string;
}

export interface AtsInput {
  cv: ResolvedCv;
  theme: ThemeManifest;
  pdf?: PdfFacts;
  /** Recommended maximum pages (default 2). */
  maxPages?: number;
}

/** Lowercase without accents or punctuation, for matching headings and text. */
export function normalizeForMatch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}#+.]+/gu, ' ')
    .trim();
}

/** Words ATS parsers use to recognize CV sections (en/es/pt stems). */
const STANDARD_HEADING_WORDS = [
  'summary',
  'profile',
  'about',
  'objective',
  'resumen',
  'perfil',
  'resumo',
  'sobre',
  'objetivo',
  'experience',
  'employment',
  'work',
  'experiencia',
  'trayectoria',
  'education',
  'educacion',
  'formacion',
  'formacao',
  'academic',
  'skills',
  'competencies',
  'competences',
  'habilidades',
  'competencias',
  'conocimientos',
  'aptitudes',
  'tecnologias',
  'languages',
  'idiomas',
  'linguas',
  'certifications',
  'certificates',
  'certificaciones',
  'certificacoes',
  'licenses',
  'courses',
  'cursos',
  'training',
  'projects',
  'proyectos',
  'projetos',
  'achievements',
  'awards',
  'accomplishments',
  'logros',
  'premios',
  'conquistas',
  'realizacoes',
  'volunteer',
  'volunteering',
  'voluntariado',
  'publications',
  'publicaciones',
  'publicacoes',
  'contact',
  'contacto',
  'contato',
  'references',
  'referencias',
  'interests',
  'intereses',
  'interesses',
  'activities',
  'actividades',
  'atividades',
  'qualifications',
  'calificaciones',
  'qualificacoes',
];

export function isStandardHeading(title: string): boolean {
  const words = normalizeForMatch(title).split(' ');
  return words.some((w) => STANDARD_HEADING_WORDS.some((s) => w === s || (s.length > 5 && w.startsWith(s))));
}

function sidebarLayout(theme: ThemeManifest): boolean {
  return theme.layout === 'sidebar-left' || theme.layout === 'sidebar-right';
}

/** Section titles in the order the theme writes them (sidebar first for sidebar-left). */
export function expectedHeadingOrder(cv: ResolvedCv, theme: ThemeManifest): string[] {
  if (!sidebarLayout(theme)) return cv.sections.map((s) => s.title);
  const inSidebar = (role: string) => theme.sections[role]?.placement === 'sidebar';
  const side = cv.sections.filter((s) => inSidebar(s.role)).map((s) => s.title);
  const main = cv.sections.filter((s) => !inSidebar(s.role)).map((s) => s.title);
  return theme.layout === 'sidebar-left' ? [...side, ...main] : [...main, ...side];
}

function readingOrder(input: AtsInput): AtsFinding {
  const text = input.pdf?.text;
  if (text === undefined) return { rule: 'readingOrder', severity: 'info', key: 'unknown' };
  const haystack = normalizeForMatch(text);
  const name = normalizeForMatch(input.cv.profile.name);
  const titles = expectedHeadingOrder(input.cv, input.theme).map(normalizeForMatch);
  const missing = titles.filter((t) => t !== '' && !haystack.includes(t));
  if (name !== '' && !haystack.includes(name)) {
    return { rule: 'readingOrder', severity: 'error', key: 'nameMissing' };
  }
  if (missing.length > 0) {
    return { rule: 'readingOrder', severity: 'warning', key: 'headingsMissing', details: missing };
  }
  let last = name === '' ? -1 : haystack.indexOf(name);
  const outOfOrder: string[] = [];
  for (const t of titles) {
    const at = haystack.indexOf(t, Math.max(0, last));
    if (at < 0) outOfOrder.push(t);
    else last = at;
  }
  return outOfOrder.length > 0
    ? { rule: 'readingOrder', severity: 'warning', key: 'outOfOrder', details: outOfOrder }
    : { rule: 'readingOrder', severity: 'ok', key: 'ok' };
}

function columns(input: AtsInput): AtsFinding {
  if (sidebarLayout(input.theme)) return { rule: 'columns', severity: 'info', key: 'sidebar' };
  const grids = input.cv.sections.filter((s) => (input.theme.sections[s.role]?.display ?? '') === 'grid');
  return grids.length > 0
    ? { rule: 'columns', severity: 'info', key: 'grid', details: grids.map((s) => s.title) }
    : { rule: 'columns', severity: 'ok', key: 'ok' };
}

function textInImages(input: AtsInput): AtsFinding {
  const graphic =
    input.cv.ratingStyle === 'stars' ||
    input.cv.ratingStyle === 'dots' ||
    input.cv.ratingStyle === 'bars' ||
    input.cv.ratingStyle === 'icon';
  const rated = input.cv.sections.flatMap((s) => s.items).filter((i) => i.rating).length;
  return graphic && rated > 0
    ? { rule: 'textInImages', severity: 'info', key: 'ratings', count: rated }
    : { rule: 'textInImages', severity: 'ok', key: 'ok' };
}

function fontsEmbedded(input: AtsInput): AtsFinding {
  const embedded = input.pdf?.fontsEmbedded;
  if (embedded === undefined || embedded === null)
    return { rule: 'fontsEmbedded', severity: 'info', key: 'unknown' };
  return embedded
    ? { rule: 'fontsEmbedded', severity: 'ok', key: 'ok' }
    : { rule: 'fontsEmbedded', severity: 'error', key: 'missing' };
}

function headings(input: AtsInput): AtsFinding {
  const odd = input.cv.sections.map((s) => s.title).filter((t) => t.trim() !== '' && !isStandardHeading(t));
  return odd.length > 0
    ? { rule: 'headings', severity: 'warning', key: 'nonStandard', details: odd }
    : { rule: 'headings', severity: 'ok', key: 'ok' };
}

function precision(value: string | null | undefined): 'year' | 'month' | null {
  if (value === null || value === undefined) return null;
  if (/^\d{4}$/.test(value)) return 'year';
  if (/^\d{4}-\d{2}/.test(value)) return 'month';
  return null;
}

/**
 * Periods (from – to) that mix "2015" and "2017-01" within one section read as inconsistent to parsers
 * and recruiters; single dates (certifications) with or without month are common and only noted.
 */
function dateFormats(input: AtsInput): AtsFinding {
  const within: string[] = [];
  const all = new Set<string>();
  for (const s of input.cv.sections) {
    const periods = new Set<string>();
    for (const item of s.items) {
      for (const v of [item.period?.start, item.period?.end]) {
        const p = precision(v);
        if (p) {
          periods.add(p);
          all.add(p);
        }
      }
      const d = precision(item.date);
      if (d) all.add(d);
    }
    if (periods.size > 1) within.push(s.title);
  }
  if (within.length > 0)
    return { rule: 'dateFormats', severity: 'warning', key: 'mixedInSection', details: within };
  return all.size > 1
    ? { rule: 'dateFormats', severity: 'info', key: 'mixedAcross' }
    : { rule: 'dateFormats', severity: 'ok', key: 'ok' };
}

function contact(input: AtsInput): AtsFinding {
  const p = input.cv.profile;
  const missing = [...(p.email ? [] : ['email']), ...(p.phone ? [] : ['phone'])];
  if (missing.length === 2) return { rule: 'contact', severity: 'error', key: 'none' };
  return missing.length === 1
    ? { rule: 'contact', severity: 'warning', key: 'partial', details: missing }
    : { rule: 'contact', severity: 'ok', key: 'ok' };
}

function pageCount(input: AtsInput): AtsFinding {
  const max = input.maxPages ?? 2;
  const pages = input.pdf?.pageCount;
  if (pages === undefined) return { rule: 'pageCount', severity: 'info', key: 'unknown' };
  return pages > max
    ? { rule: 'pageCount', severity: 'warning', key: 'tooMany', count: pages, details: [String(max)] }
    : { rule: 'pageCount', severity: 'ok', key: 'ok', count: pages };
}

function links(input: AtsInput): AtsFinding {
  const all = [
    ...input.cv.profile.links,
    ...input.cv.sections.flatMap((s) => s.items).flatMap((i) => [i.url, ...i.details.map((d) => d.url)]),
  ].filter((l) => l !== undefined);
  const bad = all.filter((l) => !/^(https?:\/\/|mailto:)/i.test(l.url)).map((l) => l.url);
  return bad.length > 0
    ? { rule: 'links', severity: 'warning', key: 'noProtocol', details: bad }
    : { rule: 'links', severity: 'ok', key: 'ok' };
}

function hiddenText(input: AtsInput): AtsFinding {
  const issues = themeContrastIssues(input.theme);
  const hidden = issues.filter((i) => i.severity === 'hidden');
  if (hidden.length > 0) {
    return { rule: 'hiddenText', severity: 'error', key: 'hidden', details: hidden.map((i) => i.foreground) };
  }
  return issues.length > 0
    ? {
        rule: 'hiddenText',
        severity: 'warning',
        key: 'lowContrast',
        details: issues.map((i) => i.foreground),
      }
    : { rule: 'hiddenText', severity: 'ok', key: 'ok' };
}

function translations(input: AtsInput): AtsFinding {
  const n = input.cv.missingTranslations.length;
  return n > 0
    ? { rule: 'translations', severity: 'warning', key: 'missing', count: n }
    : { rule: 'translations', severity: 'ok', key: 'ok' };
}

export function runAtsChecks(input: AtsInput): AtsFinding[] {
  return [
    readingOrder(input),
    columns(input),
    textInImages(input),
    fontsEmbedded(input),
    headings(input),
    dateFormats(input),
    contact(input),
    pageCount(input),
    links(input),
    hiddenText(input),
    translations(input),
  ];
}
