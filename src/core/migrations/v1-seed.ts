/**
 * schemaVersion 1 = the original seed format (fixtures/cv-fixture.json uses it): fixed top-level keys
 * (`skills`, `experience`, `education`…). Migration 1 → 2 turns it into the generic
 * section model WITHOUT inventing content: every value comes from the input.
 */
import { z } from 'zod';
import type { LocalizedText } from '../i18n/locales';
import type { LeftOutRule } from '../import/left-out';
import { ruleProblem } from '../import/problem-codes';
import { idAllocator } from '../model/ids';
import { sectionPresets } from '../model/presets';
import {
  type dateRangeSchema,
  fieldDefinitionSchema,
  localeCodeSchema,
  localizedListSchema,
  localizedTextSchema,
  MAX_SECTION_ITEMS,
  partialDateSchema,
  type CvDocument,
  type Section,
  type SectionItem,
} from '../model/schema';
import { DEFAULT_RATING_LEVELS } from '../rating/rating';

const text = localizedTextSchema;

const v1EntrySchema = z.looseObject({
  id: z.string(),
  company: text,
  role: text,
  location: text.optional(),
  start: partialDateSchema.nullable().optional(),
  end: partialDateSchema.nullable().optional(),
  bullets: z.array(text).default([]),
  stack: z.array(z.string()).default([]),
});

/** A list that becomes the items of a section, or a list of the document with the same limit. */
const list = <T extends z.ZodType>(item: T) => z.array(item).max(MAX_SECTION_ITEMS);

const seedV1Shape = z.looseObject({
  schemaVersion: z.literal(1),
  defaultLocale: localeCodeSchema,
  locales: z.array(localeCodeSchema).min(1),
  person: z.looseObject({
    name: z.string(),
    headline: text.default({}),
    location: text.default({}),
    phone: z.string().default(''),
    email: z.string().default(''),
    links: list(z.looseObject({ label: z.string(), url: z.string() })).default([]),
  }),
  summary: text.optional(),
  metadata: z
    .looseObject({
      title: text.default({}),
      subject: text.default({}),
      author: z.string().default(''),
      keywords: localizedListSchema.default({}),
      description: text.default({}),
      customProperties: list(
        z.looseObject({ key: z.string().min(1), value: z.union([z.string(), text]) }),
      ).default([]),
    })
    .optional(),
  skills: list(
    z.looseObject({
      id: z.string(),
      name: text,
      rating: z.number(),
      max: z.number().optional(),
      visible: z.boolean().default(true),
    }),
  ).default([]),
  skillsExtra: text.optional(),
  languages: list(
    z.looseObject({ id: z.string(), name: text, level: text.optional(), rating: z.number().optional() }),
  ).default([]),
  experience: list(v1EntrySchema).default([]),
  earlierExperience: list(v1EntrySchema).default([]),
  education: list(
    z.looseObject({
      id: z.string(),
      institution: text,
      degree: text.optional(),
      location: text.optional(),
      start: partialDateSchema.nullable().optional(),
      end: partialDateSchema.nullable().optional(),
    }),
  ).default([]),
  certifications: list(
    z.looseObject({
      id: z.string(),
      title: text,
      shortTitle: text.optional(),
      issuer: z.string().optional(),
      date: partialDateSchema.optional(),
      start: partialDateSchema.nullable().optional(),
      end: partialDateSchema.nullable().optional(),
      status: z.enum(['completed', 'inProgress']).optional(),
    }),
  ).default([]),
  achievements: list(z.looseObject({ id: z.string(), text })).default([]),
});

/**
 * With the rules of the document it becomes that would otherwise be found only there, where nothing is called as in
 * the file (ADR 0040). Only the first skill's `max` counts: the section takes it for all.
 */
export const seedV1Schema = seedV1Shape.superRefine((seed, ctx) => {
  const max = fieldDefinitionSchema.shape.max.safeParse(seed.skills[0]?.max);
  for (const issue of max.error?.issues ?? []) ctx.addIssue({ ...issue, path: ['skills', 0, 'max'] });
  seed.locales.forEach((locale, i) => {
    if (seed.locales.indexOf(locale) === i) return;
    ctx.addIssue({
      code: 'custom',
      path: ['locales', i],
      message: 'Duplicate locale',
      params: ruleProblem('duplicate', { value: locale }),
    });
  });
});
export type SeedV1 = z.infer<typeof seedV1Schema>;

/** The highest rating of the section: only the first skill's `max` counts. */
const maxRating = (skills: z.input<typeof seedV1Schema>['skills'] = []) => skills[0]?.max ?? 5;

/** What `migrateV1ToV2` leaves out of what a seed may have (ADR 0042). A test compares the two. */
export const seedLeftOut =
  ({ skills }: Pick<z.input<typeof seedV1Schema>, 'skills'>): LeftOutRule =>
  (name, value) =>
    name === 'skills.max' && value !== maxRating(skills) ? 'unused' : null;

/** Ids from the seed are kept when valid, otherwise slugified and de-duplicated. */
function itemIdFactory(): (raw: string) => string {
  return idAllocator();
}

function compact(values: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined));
}

function range(
  start: string | null | undefined,
  end: string | null | undefined,
): z.infer<typeof dateRangeSchema> | undefined {
  if (start === undefined && end === undefined) return undefined;
  return { start: start ?? null, end: end ?? null };
}

function withItems(section: Section, items: SectionItem[]): Section {
  return { ...section, items };
}

function entriesItems(entries: SeedV1['experience']): SectionItem[] {
  const id = itemIdFactory();
  return entries.map((e) => ({
    id: id(e.id),
    visible: true,
    values: compact({
      company: e.company,
      role: e.role,
      location: e.location,
      period: range(e.start, e.end),
      bullets: e.bullets,
      stack: e.stack,
    }),
  }));
}

/** A v2 document: the current shape before variants were added (v3). */
export type CvDocumentV2 = Omit<CvDocument, 'schemaVersion' | 'variants'> & { schemaVersion: 2 };

export function migrateV1ToV2(seed: SeedV1): CvDocumentV2 {
  const locales = seed.locales.includes(seed.defaultLocale)
    ? seed.locales
    : [seed.defaultLocale, ...seed.locales];
  const sections: Section[] = [];

  if (seed.summary !== undefined) {
    sections.push(
      withItems(sectionPresets.summary(), [{ id: 'summary', visible: true, values: { text: seed.summary } }]),
    );
  }

  {
    const id = itemIdFactory();
    const max = maxRating(seed.skills);
    const skills = sectionPresets.skills();
    skills.fields = skills.fields.map((f) => (f.type === 'rating' ? { ...f, max } : f));
    if (seed.skillsExtra !== undefined) skills.footnote = seed.skillsExtra;
    sections.push(
      withItems(
        skills,
        seed.skills.map((s) => ({
          id: id(s.id),
          visible: s.visible,
          values: { name: s.name, rating: s.rating },
        })),
      ),
    );
  }

  {
    const id = itemIdFactory();
    sections.push(
      withItems(
        sectionPresets.languages(),
        seed.languages.map((l) => ({
          id: id(l.id),
          visible: true,
          values: compact({ name: l.name, level: l.level, rating: l.rating }),
        })),
      ),
    );
  }

  sections.push(withItems(sectionPresets.experience(), entriesItems(seed.experience)));
  if (seed.earlierExperience.length > 0) {
    sections.push(withItems(sectionPresets.earlierExperience(), entriesItems(seed.earlierExperience)));
  }

  {
    const id = itemIdFactory();
    sections.push(
      withItems(
        sectionPresets.education(),
        seed.education.map((e) => ({
          id: id(e.id),
          visible: true,
          values: compact({
            institution: e.institution,
            degree: e.degree,
            location: e.location,
            period: range(e.start, e.end),
          }),
        })),
      ),
    );
  }

  {
    const id = itemIdFactory();
    sections.push(
      withItems(
        sectionPresets.certifications(),
        seed.certifications.map((c) => ({
          id: id(c.id),
          visible: true,
          values: compact({
            title: c.title,
            'short-title': c.shortTitle,
            issuer: c.issuer,
            date: c.date,
            period: range(c.start, c.end),
            status: c.status === 'inProgress' ? 'in-progress' : c.status,
          }),
        })),
      ),
    );
  }

  if (seed.achievements.length > 0) {
    const id = itemIdFactory();
    sections.push(
      withItems(
        sectionPresets.achievements(),
        seed.achievements.map((a) => ({ id: id(a.id), visible: true, values: { text: a.text } })),
      ),
    );
  }

  const meta = seed.metadata;
  const propId = itemIdFactory();
  const linkId = itemIdFactory();
  const emptyText: LocalizedText = {};
  return {
    schemaVersion: 2,
    locales: { available: locales, default: seed.defaultLocale },
    profile: {
      name: seed.person.name,
      headline: seed.person.headline,
      location: seed.person.location,
      phone: seed.person.phone,
      email: seed.person.email,
      links: seed.person.links.map((l) => ({ id: linkId(l.label), label: l.label, url: l.url })),
    },
    metadata: {
      title: meta?.title ?? emptyText,
      subject: meta?.subject ?? emptyText,
      author: meta?.author ?? seed.person.name,
      keywords: meta?.keywords ?? {},
      description: meta?.description ?? emptyText,
      customProperties: (meta?.customProperties ?? []).map((p) => ({
        id: propId(p.key),
        key: p.key,
        value: p.value,
      })),
    },
    ratingLevels: DEFAULT_RATING_LEVELS.map((l) => ({ ...l, label: { ...l.label } })),
    sections,
  };
}
