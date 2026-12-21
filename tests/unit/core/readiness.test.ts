import { describe, expect, it } from 'vitest';
import { themeResolveOptions } from '@core/export/formats';
import type { CvDocument, Variant } from '@core/model/schema';
import { createEmptyDocument } from '@core/project/empty';
import {
  computeReadiness,
  milestoneOf,
  milestoneToCelebrate,
  READINESS_CRITERIA,
  READINESS_GROUP,
  READINESS_WEIGHTS,
  type Readiness,
  type ReadinessCriterion,
  type ReadinessCriterionId,
} from '@core/readiness/score';
import { resolveCv } from '@core/resolver/resolve';
import { omitKey } from '@core/util/object';
import { defaultVariant } from '@core/variants/schema';
import { fixtureDocument, loadTheme, section } from './helpers';

function measure(
  doc: CvDocument,
  options: { locale?: string; theme?: string; pageCount?: number; variant?: (v: Variant) => Variant } = {},
): Readiness {
  const themeId = options.theme ?? 'minimal-ats';
  const theme = loadTheme(themeId);
  const base = defaultVariant(options.locale ?? 'en', themeId);
  const variant = options.variant ? options.variant(base) : base;
  const cv = resolveCv(doc, variant, themeResolveOptions(theme));
  return computeReadiness({
    doc,
    variant,
    cv,
    theme: theme.manifest,
    ...(options.pageCount !== undefined ? { pageCount: options.pageCount } : {}),
  });
}

function criterion(r: Readiness, id: ReadinessCriterionId): ReadinessCriterion {
  const c = r.criteria.find((x) => x.id === id);
  if (!c) throw new Error(`no criterion ${id}`);
  return c;
}

/** The fixture mixes "2015" with "2017-01" in Earlier Experience on purpose (ATS review); give it months. */
function consistentDates(doc: CvDocument): CvDocument {
  for (const item of section(doc, 'earlier-experience').items) {
    const period = item.values.period as { start: string; end: string | null };
    item.values.period = {
      start: period.start.length === 4 ? `${period.start}-01` : period.start,
      end: period.end?.length === 4 ? `${period.end}-12` : period.end,
    };
  }
  return doc;
}

describe('CV readiness: criteria and weights', () => {
  it('has a weight and a group for every criterion, adding up to 100 (65 content, 35 format)', () => {
    expect(Object.keys(READINESS_WEIGHTS).sort()).toEqual([...READINESS_CRITERIA].sort());
    const sum = (group: 'content' | 'format') =>
      READINESS_CRITERIA.filter((id) => READINESS_GROUP[id] === group).reduce(
        (n, id) => n + READINESS_WEIGHTS[id],
        0,
      );
    expect(sum('content')).toBe(65);
    expect(sum('format')).toBe(35);
  });

  it('reports every criterion, in list order, whatever its status', () => {
    expect(measure(fixtureDocument(), { pageCount: 2 }).criteria.map((c) => c.id)).toEqual([
      ...READINESS_CRITERIA,
    ]);
  });

  it('the fixture in its main language: only the mixed date formats are left, translations do not apply', () => {
    const r = measure(fixtureDocument(), { pageCount: 2 });
    expect(r.next.map((c) => [c.id, c.reason, c.details])).toEqual([
      ['dateFormats', 'mixedInSection', ['Earlier Experience']],
    ]);
    expect(criterion(r, 'dateFormats').fix).toEqual({ kind: 'section', sectionId: 'earlier-experience' });
    expect(criterion(r, 'translations')).toMatchObject({
      status: 'notApplicable',
      reason: 'defaultLanguage',
      gain: 0,
    });
    // 85 of the 90 points that count (translations do not).
    expect(r.percent).toBe(94);
    expect(criterion(r, 'dateFormats').gain).toBe(6);
  });

  it('reaches 100 % only when nothing is left to do', () => {
    const r = measure(consistentDates(fixtureDocument()), { pageCount: 2 });
    expect(r.next).toEqual([]);
    expect(r.percent).toBe(100);
  });

  it('a link without https:// costs its share: 5 of the 90 points that count', () => {
    const doc = consistentDates(fixtureDocument());
    doc.profile.links.push({ id: 'portfolio', label: 'Portfolio', url: 'example.org/ana' });
    const r = measure(doc, { pageCount: 2 });
    expect(r.next.map((c) => c.id)).toEqual(['links']);
    expect(r.percent).toBe(94);
  });
});

describe('CV readiness: content', () => {
  it('a blank CV: low figure, the biggest gains first, each with where to fix it', () => {
    const r = measure(createEmptyDocument(), { pageCount: 1 });
    expect(r.percent).toBeLessThan(40);
    expect(r.next.slice(0, 2).map((c) => c.id)).toEqual(['summary', 'experience']);
    expect(criterion(r, 'summary')).toMatchObject({
      status: 'todo',
      reason: 'empty',
      fix: { kind: 'section', sectionId: 'summary' },
    });
    expect(criterion(r, 'name').fix).toEqual({ kind: 'profile', field: 'name' });
    expect(criterion(r, 'experience')).toMatchObject({
      reason: 'empty',
      fix: { kind: 'section', sectionId: 'experience' },
    });
    // Nothing to describe yet: the job details wait for a job.
    expect(criterion(r, 'experienceDetails')).toMatchObject({
      status: 'notApplicable',
      reason: 'noExperience',
    });
    // Gains are shares of the points that count.
    const counted = r.criteria.filter((c) => c.status === 'done' || c.status === 'todo');
    const total = counted.reduce((n, c) => n + c.weight, 0);
    expect(criterion(r, 'summary').gain).toBe(Math.round((10 * 100) / total));
  });

  it('a missing section is to be added; one the variant hides on purpose does not apply', () => {
    const doc = fixtureDocument();
    doc.sections = doc.sections.filter((s) => s.role !== 'summary');
    expect(criterion(measure(doc, { pageCount: 2 }), 'summary')).toMatchObject({
      status: 'todo',
      reason: 'missing',
      fix: { kind: 'addSection', role: 'summary' },
    });

    const hidden = measure(fixtureDocument(), {
      pageCount: 2,
      variant: (v) => ({ ...v, sections: { summary: { visible: false }, education: { visible: false } } }),
    });
    expect(criterion(hidden, 'summary')).toMatchObject({ status: 'notApplicable', reason: 'hidden' });
    expect(criterion(hidden, 'education')).toMatchObject({ status: 'notApplicable', reason: 'hidden' });
  });

  it('experience never stops counting: hidden by the variant it is still to do, on the Variants screen', () => {
    const r = measure(fixtureDocument(), {
      pageCount: 2,
      variant: (v) => ({
        ...v,
        sections: { experience: { visible: false }, 'earlier-experience': { visible: false } },
      }),
    });
    expect(criterion(r, 'experience')).toMatchObject({
      status: 'todo',
      reason: 'hidden',
      fix: { kind: 'screen', screen: 'variants' },
    });
  });

  it('jobs without a start date are "undated", and the latest job needs bullets or a description', () => {
    const doc = fixtureDocument();
    for (const s of doc.sections.filter((x) => x.role === 'experience' || x.role === 'earlierExperience'))
      for (const item of s.items) item.values.period = { start: '', end: null };
    expect(criterion(measure(doc, { pageCount: 2 }), 'experience')).toMatchObject({
      status: 'todo',
      reason: 'undated',
    });

    const plain = fixtureDocument();
    const latest = section(plain, 'experience').items[0];
    if (!latest) throw new Error('fixture has jobs');
    latest.values.bullets = {};
    const r = measure(plain, { pageCount: 2 });
    expect(criterion(r, 'experienceDetails')).toMatchObject({
      status: 'todo',
      reason: 'missing',
      details: ['Senior QA Engineer'],
      fix: { kind: 'section', sectionId: 'experience', itemId: latest.id, fieldId: 'bullets' },
    });
  });

  it('missing contact details point at the profile field', () => {
    const doc = fixtureDocument();
    doc.profile.email = '';
    doc.profile.headline = {};
    const r = measure(doc, { pageCount: 2 });
    expect(criterion(r, 'email')).toMatchObject({ status: 'todo', fix: { kind: 'profile', field: 'email' } });
    expect(criterion(r, 'headline')).toMatchObject({
      status: 'todo',
      fix: { kind: 'profile', field: 'headline' },
    });
    expect(criterion(r, 'phone').status).toBe('done');
  });

  it('in another language, every missing translation counts against it until translated', () => {
    expect(criterion(measure(fixtureDocument(), { locale: 'es', pageCount: 2 }), 'translations').status).toBe(
      'done',
    );
    const doc = fixtureDocument();
    const summary = section(doc, 'summary').items[0];
    if (!summary) throw new Error('fixture has a summary');
    delete (summary.values.text as Record<string, string>).es;
    const r = measure(doc, { locale: 'es', pageCount: 2 });
    expect(criterion(r, 'translations')).toMatchObject({
      status: 'todo',
      reason: 'missing',
      count: 1,
      fix: { kind: 'translations' },
    });
  });
});

describe('CV readiness: hidden is not missing', () => {
  it('a section unticked in the section list (the document) is hidden on purpose, not "empty"', () => {
    const doc = fixtureDocument();
    section(doc, 'summary').visible = false;
    expect(criterion(measure(doc, { pageCount: 2 }), 'summary')).toMatchObject({
      status: 'notApplicable',
      reason: 'hidden',
    });
  });

  it('a section whose every item is hidden does not count as empty either', () => {
    const doc = fixtureDocument();
    for (const item of section(doc, 'education').items) item.visible = false;
    expect(criterion(measure(doc, { pageCount: 2 }), 'education')).toMatchObject({
      status: 'notApplicable',
      reason: 'hidden',
    });
  });

  it('experience unticked in the section list: to do, back in that list', () => {
    const doc = fixtureDocument();
    section(doc, 'experience').visible = false;
    section(doc, 'earlier-experience').visible = false;
    expect(criterion(measure(doc, { pageCount: 2 }), 'experience')).toMatchObject({
      status: 'todo',
      reason: 'hiddenInDocument',
      fix: { kind: 'section', sectionId: 'experience' },
    });
  });

  it('jobs with dates but no title miss their title, not their dates', () => {
    const doc = fixtureDocument();
    for (const s of doc.sections.filter((x) => x.role === 'experience' || x.role === 'earlierExperience')) {
      const title = s.fields.find((f) => f.role === 'title');
      for (const item of s.items) if (title) item.values = omitKey(item.values, title.id);
    }
    const first = section(doc, 'experience').items[0];
    expect(criterion(measure(doc, { pageCount: 2 }), 'experience')).toMatchObject({
      status: 'todo',
      reason: 'untitled',
      fix: { kind: 'section', sectionId: 'experience', itemId: first?.id, fieldId: 'role' },
    });
  });
});

describe('CV readiness: format', () => {
  it('the page count is "not checked yet" until a preview is printed, and left out of the figure', () => {
    const doc = consistentDates(fixtureDocument());
    const unknown = measure(doc);
    expect(criterion(unknown, 'pageCount')).toMatchObject({ status: 'pending', gain: 0 });
    expect(unknown.percent).toBe(100);
    const long = measure(doc, { pageCount: 3 });
    expect(criterion(long, 'pageCount')).toMatchObject({
      status: 'todo',
      reason: 'tooMany',
      count: 3,
      details: ['2'],
      fix: { kind: 'screen', screen: 'variants' },
    });
    // 82 of 90 points.
    expect(long.percent).toBe(91);
  });

  it('a sidebar theme with graphic ratings: two notes to do, sent to Themes and Variants', () => {
    const r = measure(fixtureDocument(), { theme: 'teal-sidebar', pageCount: 2 });
    expect(criterion(r, 'columns')).toMatchObject({
      status: 'todo',
      reason: 'sidebar',
      fix: { kind: 'screen', screen: 'themes' },
    });
    expect(criterion(r, 'ratingsAsText')).toMatchObject({
      status: 'todo',
      reason: 'ratings',
      fix: { kind: 'screen', screen: 'variants' },
    });
    const asText = measure(fixtureDocument(), {
      theme: 'teal-sidebar',
      pageCount: 2,
      variant: (v) => ({ ...v, ratingStyle: 'text' }),
    });
    expect(criterion(asText, 'ratingsAsText').status).toBe('done');
  });

  it('ratings and links do not apply to a CV without them', () => {
    const r = measure(createEmptyDocument(), { pageCount: 1 });
    expect(criterion(r, 'ratingsAsText').status).toBe('notApplicable');
    expect(criterion(r, 'links').status).toBe('notApplicable');
  });

  it('a link without https:// points at the profile links or at the item that has it', () => {
    const doc = fixtureDocument();
    doc.profile.links.push({ id: 'portfolio', label: 'Portfolio', url: 'example.org/ana' });
    expect(criterion(measure(doc, { pageCount: 2 }), 'links')).toMatchObject({
      status: 'todo',
      reason: 'noProtocol',
      details: ['example.org/ana'],
      fix: { kind: 'profile', field: 'links' },
    });
  });

  it('a heading parsers do not know points at its section', () => {
    const doc = fixtureDocument();
    section(doc, 'achievements').title = { en: 'Things I am proud of', es: 'Cosas', pt: 'Coisas' };
    expect(criterion(measure(doc, { pageCount: 2 }), 'headings')).toMatchObject({
      status: 'todo',
      reason: 'nonStandard',
      details: ['Things I am proud of'],
      fix: { kind: 'section', sectionId: 'achievements' },
    });
  });
});

describe('CV readiness: milestones', () => {
  it('50, 80 and 100 %', () => {
    expect([0, 49, 50, 79, 80, 99, 100].map(milestoneOf)).toEqual([0, 0, 50, 50, 80, 80, 100]);
  });

  it('celebrates only a trusted figure, only higher than before, and only the highest reached', () => {
    const at94 = measure(fixtureDocument(), { pageCount: 2 });
    expect(milestoneToCelebrate(0, at94, true)).toBe(80);
    expect(milestoneToCelebrate(50, at94, true)).toBe(80);
    expect(milestoneToCelebrate(80, at94, true)).toBeNull();
    // Preferences not read yet: nothing.
    expect(milestoneToCelebrate(null, at94, true)).toBeNull();
    // A length measured on an older version of the CV: nothing (it may have grown a page since).
    expect(milestoneToCelebrate(0, at94, false)).toBeNull();
    // The length unknown: the figure could be too high.
    const complete = consistentDates(fixtureDocument());
    expect(measure(complete).percent).toBe(100);
    expect(milestoneToCelebrate(80, measure(complete), true)).toBeNull();
    expect(milestoneToCelebrate(80, measure(complete, { pageCount: 2 }), true)).toBe(100);
    // Below the first milestone: nothing.
    expect(milestoneToCelebrate(0, measure(createEmptyDocument(), { pageCount: 1 }), true)).toBeNull();
  });
});
