/**
 * JSON Resume (https://jsonresume.org/schema, v1.0.0) import/export.
 *
 * Export works from the ResolvedCv (one language, filtered by the variant). Import maps a JSON
 * Resume document into the generic section model. Nothing is invented: unknown ratings stay empty.
 */
import { z } from 'zod';
import { isPartialDate } from '../dates/partial-date';
import { idAllocator } from '../model/ids';
import type { LeftOutRule } from '../import/left-out';
import { sectionPresets } from '../model/presets';
import { MAX_SECTION_ITEMS, type CvDocument, type Section, type SectionItem } from '../model/schema';
import { createEmptyDocument } from '../project/empty';
import type { ResolvedCv, ResolvedItem, ResolvedSection } from '../resolver/types';
import { clipText, placeIn } from '../util/text';

export const JSON_RESUME_SCHEMA_URL =
  'https://raw.githubusercontent.com/jsonresume/resume-schema/v1.0.0/schema.json';

// ---------------------------------------------------------------- export

/** Longest kind of project: the title of its section, which is written again in every project. */
const MAX_PROJECT_TYPE_LENGTH = 500;

/** `ana` in `https://example.com/ana/`: the user name JSON Resume asks for beside a profile's link. */
function lastPathSegment(url: string): string {
  let end = url.length;
  while (url[end - 1] === '/') end--;
  return url.slice(url.lastIndexOf('/', end - 1) + 1, end);
}

function dates(item: ResolvedItem): { startDate?: string; endDate?: string } {
  if (item.period) {
    return {
      ...(item.period.start ? { startDate: item.period.start } : {}),
      // JSON Resume convention: no endDate = current.
      ...(item.period.end ? { endDate: item.period.end } : {}),
    };
  }
  return item.date ? { endDate: item.date } : {};
}

function byRole(cv: ResolvedCv, ...roles: string[]): ResolvedSection[] {
  return cv.sections.filter((s) => roles.includes(s.role));
}

export function toJsonResume(cv: ResolvedCv): Record<string, unknown> {
  const p = cv.profile;
  const summary = byRole(cv, 'summary')
    .flatMap((s) => s.items.map((i) => i.body))
    .join('\n\n');
  const standard = new Set([
    'summary',
    'skills',
    'languages',
    'experience',
    'earlierExperience',
    'education',
    'certifications',
    'achievements',
  ]);

  const work = byRole(cv, 'experience', 'earlierExperience').flatMap((s) =>
    s.items.map((i) => ({
      name: i.organization,
      position: i.title,
      ...(i.location ? { location: i.location } : {}),
      ...dates(i),
      ...(i.body ? { summary: i.body } : {}),
      highlights: i.bullets,
    })),
  );

  return {
    $schema: JSON_RESUME_SCHEMA_URL,
    basics: {
      name: p.name,
      label: p.headline,
      email: p.email,
      phone: p.phone,
      summary,
      location: { city: p.location },
      profiles: p.links.map((l) => ({
        network: l.label,
        url: l.url,
        username: lastPathSegment(l.url),
      })),
    },
    work,
    education: byRole(cv, 'education').flatMap((s) =>
      s.items.map((i) => ({ institution: i.organization, area: i.title, studyType: '', ...dates(i) })),
    ),
    skills: byRole(cv, 'skills').flatMap((s) =>
      s.items.map((i) => ({ name: i.title, level: i.rating?.levelLabel ?? '', keywords: [] as string[] })),
    ),
    languages: byRole(cv, 'languages').flatMap((s) =>
      s.items.map((i) => ({ language: i.title, fluency: i.level || (i.rating?.levelLabel ?? '') })),
    ),
    certificates: byRole(cv, 'certifications').flatMap((s) =>
      s.items.map((i) => ({
        name: i.title,
        ...(i.organization ? { issuer: i.organization } : {}),
        ...(i.date ? { date: i.date } : i.period?.start ? { date: i.period.start } : {}),
      })),
    ),
    awards: byRole(cv, 'achievements').flatMap((s) => s.items.map((i) => ({ title: i.body || i.title }))),
    projects: cv.sections
      .filter((s) => !standard.has(s.role))
      .flatMap((s) =>
        s.items.map((i) => ({
          name: i.title || i.organization || i.body,
          ...(i.body ? { description: i.body } : {}),
          highlights: i.bullets,
          ...(i.url ? { url: i.url.url } : {}),
          ...dates(i),
          keywords: i.tags.flatMap((t) => t.values),
          type: clipText(s.title, MAX_PROJECT_TYPE_LENGTH),
        })),
      ),
    meta: { language: cv.locale, ...(cv.metadata.generator ? { generator: cv.metadata.generator } : {}) },
  };
}

// ---------------------------------------------------------------- import

const str = z.string().optional();
const dateish = z.string().optional();
/** Every list in a JSON Resume, capped like a section of the CV (SA-20261223-02). */
const list = <T extends z.ZodType>(item: T) => z.array(item).max(MAX_SECTION_ITEMS);

export const jsonResumeSchema = z.looseObject({
  basics: z
    .looseObject({
      name: str,
      label: str,
      email: str,
      phone: str,
      url: str,
      summary: str,
      location: z.looseObject({ address: str, city: str, region: str, countryCode: str }).optional(),
      profiles: list(z.looseObject({ network: str, url: str, username: str })).optional(),
    })
    .optional(),
  work: list(
    z.looseObject({
      name: str,
      position: str,
      location: str,
      startDate: dateish,
      endDate: dateish,
      summary: str,
      highlights: list(z.string()).optional(),
    }),
  ).optional(),
  volunteer: list(
    z.looseObject({
      organization: str,
      position: str,
      startDate: dateish,
      endDate: dateish,
      summary: str,
      highlights: list(z.string()).optional(),
    }),
  ).optional(),
  education: list(
    z.looseObject({ institution: str, area: str, studyType: str, startDate: dateish, endDate: dateish }),
  ).optional(),
  skills: list(z.looseObject({ name: str, level: str, keywords: list(z.string()).optional() })).optional(),
  languages: list(z.looseObject({ language: str, fluency: str })).optional(),
  certificates: list(z.looseObject({ name: str, issuer: str, date: dateish, url: str })).optional(),
  awards: list(z.looseObject({ title: str, awarder: str, date: dateish, summary: str })).optional(),
  projects: list(
    z.looseObject({
      name: str,
      description: str,
      url: str,
      startDate: dateish,
      endDate: dateish,
      highlights: list(z.string()).optional(),
    }),
  ).optional(),
  meta: z.looseObject({ language: str }).optional(),
});
export type JsonResume = z.infer<typeof jsonResumeSchema>;

export function looksLikeJsonResume(json: unknown): boolean {
  return typeof json === 'object' && json !== null && !('schemaVersion' in json) && 'basics' in json;
}

/** `2014-06-01` → `2014-06`; `2014` stays; anything else → null. */
export function toPartialDate(value: string | undefined): string | null {
  if (value === undefined) return null;
  const v = value.trim().slice(0, 7);
  if (isPartialDate(v)) return v;
  const year = value.trim().slice(0, 4);
  return isPartialDate(year) ? year : null;
}

/** Only unambiguous level words map to a rating; anything else stays unrated (never invented). */
const SKILL_LEVELS: ReadonlyMap<string, number> = new Map([
  ['master', 5],
  ['expert', 5],
  ['advanced', 4],
  ['intermediate', 3],
  ['beginner', 2],
  ['basic', 2],
]);

const skillLevel = (level: string | undefined) => SKILL_LEVELS.get((level ?? '').trim().toLowerCase());

const isLanguage = (code: string) => /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(code);

/** Keys with no place in the CV. */
const NO_PLACE: ReadonlySet<string> = new Set([
  'basics.location.address',
  'skills.keywords',
  'certificates.url',
  'projects.url',
]);

/** About the file, not the CV: its version, its address, what wrote it. */
export const JSON_RESUME_ASIDE: ReadonlySet<string> = new Set(['meta']);

/** An end written in words: no end date, which is what the CV gets. */
// prettier-ignore
const TO_DATE: ReadonlySet<string> = new Set([
  'present', 'current', 'currently', 'now', 'today', 'ongoing', 'to date', 'till date', 'until now',
  'presente', 'actual', 'actualmente', 'actualidad', 'la actualidad', 'hoy', 'hasta hoy', 'en curso', 'a la fecha',
  'hasta la fecha', 'atual', 'atualmente', 'hoje', 'até hoje', 'em andamento', 'até o momento',
]);

/** What `fromJsonResume` leaves out of what a JSON Resume may have (ADR 0042). A test compares the two. */
export const jsonResumeLeftOut: LeftOutRule = (name, value, beside) => {
  if (NO_PLACE.has(name)) return 'unused';
  if (typeof value !== 'string') return null;
  const text = value.trim();
  const key = name.slice(name.lastIndexOf('.') + 1);
  if (key === 'startDate' || key === 'endDate' || key === 'date') {
    const read = toPartialDate(value);
    if (read === null) return key === 'endDate' && TO_DATE.has(text.toLowerCase()) ? null : 'date';
    return read.length > 4 || read === text ? null : 'year';
  }
  if (name === 'skills.level') return skillLevel(value) === undefined ? 'level' : null;
  if (name === 'meta.language') return isLanguage(value) ? null : 'language';
  if (name === 'basics.profiles.network' || name === 'basics.profiles.username') {
    const has = (field: 'url' | 'network') =>
      typeof beside[field] === 'string' && beside[field].trim() !== '';
    // A profile is its link: without one there is nothing to show. Told once, at the first of the two.
    if (!has('url')) return key === 'username' && has('network') ? null : 'noLink';
    return key === 'username' && placeIn(String(beside.url), text) === -1 ? 'unused' : null;
  }
  return null;
};

export function fromJsonResume(json: JsonResume): CvDocument {
  const language = json.meta?.language ?? '';
  const locale = isLanguage(language) ? language : 'en';
  const doc = createEmptyDocument([locale], locale);
  const L = (text: string | undefined) =>
    text && text.trim() !== '' ? { [locale]: text.trim() } : undefined;
  const b = json.basics ?? {};

  const loc = b.location;
  doc.profile = {
    name: b.name?.trim() ?? '',
    headline: L(b.label) ?? {},
    location:
      L([loc?.city, loc?.region, loc?.countryCode].filter((x) => x && x.trim() !== '').join(', ')) ?? {},
    phone: b.phone?.trim() ?? '',
    email: b.email?.trim() ?? '',
    links: [],
  };
  const linkId = idAllocator();
  const addLink = (label: string, url: string | undefined) => {
    if (!url || url.trim() === '') return;
    doc.profile.links.push({ id: linkId(label || 'link'), label, url: url.trim() });
  };
  if (b.url) addLink('Website', b.url);
  for (const prof of b.profiles ?? []) addLink(prof.network ?? 'Profile', prof.url);
  doc.metadata.author = doc.profile.name;

  const makeIds = () => {
    const next = idAllocator();
    return (text: string | undefined) => next(text ?? 'item');
  };
  const range = (start: string | undefined, end: string | undefined) => {
    const s = toPartialDate(start);
    const e = toPartialDate(end);
    if (s === null && e === null) return undefined;
    return { start: s, end: e }; // no end date = current (JSON Resume convention)
  };
  const compact = (values: Record<string, unknown>) =>
    Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined));
  const fill = (id: string, items: SectionItem[]) => {
    const section = doc.sections.find((s) => s.id === id);
    if (section) section.items = items;
  };
  const bullets = (summary: string | undefined, highlights: string[] | undefined) =>
    [summary, ...(highlights ?? [])]
      .filter((t): t is string => !!t && t.trim() !== '')
      .map((t) => ({ [locale]: t.trim() }));

  if (b.summary)
    fill('summary', [{ id: 'summary', visible: true, values: { text: { [locale]: b.summary.trim() } } }]);

  const workId = makeIds();
  fill(
    'experience',
    (json.work ?? []).map((w) => ({
      id: workId(w.name),
      visible: true,
      values: compact({
        company: L(w.name) ?? {},
        role: L(w.position) ?? {},
        location: L(w.location),
        period: range(w.startDate, w.endDate),
        bullets: bullets(w.summary, w.highlights),
        stack: [],
      }),
    })),
  );

  const eduId = makeIds();
  fill(
    'education',
    (json.education ?? []).map((e) => ({
      id: eduId(e.institution),
      visible: true,
      values: compact({
        institution: L(e.institution) ?? {},
        degree: L([e.studyType, e.area].filter((x) => x && x.trim() !== '').join(' – ')),
        period: range(e.startDate, e.endDate),
      }),
    })),
  );

  const skillId = makeIds();
  fill(
    'skills',
    (json.skills ?? []).map((s) => ({
      id: skillId(s.name),
      visible: true,
      values: compact({ name: L(s.name) ?? {}, rating: skillLevel(s.level) }),
    })),
  );

  const langId = makeIds();
  fill(
    'languages',
    (json.languages ?? []).map((l) => ({
      id: langId(l.language),
      visible: true,
      values: compact({ name: L(l.language) ?? {}, level: L(l.fluency) }),
    })),
  );

  const certId = makeIds();
  fill(
    'certifications',
    (json.certificates ?? []).map((c) => ({
      id: certId(c.name),
      visible: true,
      values: compact({
        title: L(c.name) ?? {},
        issuer: c.issuer?.trim() || undefined,
        date: toPartialDate(c.date) ?? undefined,
        status: 'completed',
      }),
    })),
  );

  const awardId = makeIds();
  fill(
    'achievements',
    (json.awards ?? []).map((a) => ({
      id: awardId(a.title),
      visible: true,
      values: {
        text: {
          [locale]: [a.title, a.awarder, toPartialDate(a.date), a.summary]
            .filter((x) => x && x.trim() !== '')
            .join(' – '),
        },
      },
    })),
  );

  const extraSection = (id: string, role: string, title: Section['title'], items: SectionItem[]) => {
    if (items.length === 0) return;
    const base = sectionPresets.experience();
    doc.sections.push({ ...base, id, role, title, items });
  };
  const volId = makeIds();
  extraSection(
    'volunteer',
    'volunteer',
    { en: 'Volunteering', es: 'Voluntariado', pt: 'Voluntariado' },
    (json.volunteer ?? []).map((v) => ({
      id: volId(v.organization),
      visible: true,
      values: compact({
        company: L(v.organization) ?? {},
        role: L(v.position) ?? {},
        period: range(v.startDate, v.endDate),
        bullets: bullets(v.summary, v.highlights),
        stack: [],
      }),
    })),
  );
  const projId = makeIds();
  extraSection(
    'projects',
    'projects',
    { en: 'Projects', es: 'Proyectos', pt: 'Projetos' },
    (json.projects ?? []).map((p) => ({
      id: projId(p.name),
      visible: true,
      values: compact({
        company: L(p.name) ?? {},
        role: {},
        period: range(p.startDate, p.endDate),
        bullets: bullets(p.description, p.highlights),
        stack: [],
      }),
    })),
  );

  // Empty standard sections are kept (the user can fill or hide them).
  return doc;
}
