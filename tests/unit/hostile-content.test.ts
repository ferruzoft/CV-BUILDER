/**
 * What a project file within every limit may hold and still open: values that do not fit their field, names that are
 * also names of JavaScript, and small texts that multiply (SA-20261223-25, -27; found in the second review of the
 * fixes). A file like these must cost what its size costs, and must never make a screen fail.
 */
import { deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { runAtsChecks } from '@core/ats/rules';
import { formatPartialDate } from '@core/dates/partial-date';
import { renderDocx } from '@core/export/docx';
import { renderFilename } from '@core/export/filename';
import { toJsonResume } from '@core/export/json-resume';
import { renderMarkdown, renderPlainText } from '@core/export/text-formats';
import { translationGaps } from '@core/i18n/translation-status';
import { matchOffer, variantCoverages } from '@core/matching/offer';
import { variantMetadata } from '@core/metadata/propose';
import {
  FIELD_TYPES,
  MAX_DOCUMENT_BYTES,
  TRANSLATABLE_FIELD_TYPES,
  withinDocumentSize,
  type CvDocument,
  type FieldDefinition,
  type SectionItem,
} from '@core/model/schema';
import { changeFieldType, planFieldTypeChange } from '@core/model/structure';
import { parseDocument, validateContent } from '@core/model/validate';
import { ratingIconSchema } from '@core/rating/icon';
import { computeReadiness } from '@core/readiness/score';
import { renderHtml } from '@core/render/html';
import { resolveCv } from '@core/resolver/resolve';
import { stylesheetProblems } from '@core/themes/stylesheet-policy';
import { defaultVariant } from '@core/variants/schema';
import { fixtureDocument, loadTheme } from './core/helpers';

/** Far more than any of these take once they are linear, far less than any took when they were not. */
const SOON = 1000;

function took(work: () => unknown): number {
  const started = performance.now();
  work();
  return performance.now() - started;
}

const field = (id: string, type: FieldDefinition['type'], more: Partial<FieldDefinition> = {}) => ({
  id,
  label: { en: id },
  type,
  translatable: false,
  required: false,
  visible: true,
  ...more,
});
const item = (id: string, values: SectionItem['values']): SectionItem => ({ id, visible: true, values });

/** The fixture's person with one section of these fields and items, accepted as an imported file would be. */
function cvWith(fields: FieldDefinition[], items: SectionItem[], change?: (doc: CvDocument) => void) {
  const doc = fixtureDocument();
  doc.sections = [
    { id: 's', title: { en: 'S' }, type: 'entries', visible: true, sortMode: 'auto', fields, items },
  ];
  doc.locales = { available: ['en', 'es'], default: 'en' };
  doc.variants = [defaultVariant('en')];
  change?.(doc);
  const parsed = parseDocument(doc);
  if (!parsed.ok) throw new Error(`Not accepted: ${JSON.stringify(parsed.issues[0])}`);
  return parsed.document;
}
const resolved = (doc: CvDocument) => resolveCv(doc, doc.variants[0]!);

describe('values that do not fit their field', () => {
  const WRONG: unknown[] = [
    'text',
    '',
    7,
    true,
    null,
    [],
    ['a', 1, null, { en: 'b' }],
    [{ en: 5 }, { en: ['c'] }],
    {},
    { en: 'one', es: 2 },
    { en: ['a', 2, null] },
    { en: { es: 'x' } },
    { start: 2020, end: 2021 },
    { start: '2020-01' },
    { start: {}, end: [] },
    { toString: 1, valueOf: 1 },
  ];
  const theme = loadTheme('minimal-ats');
  const cases = FIELD_TYPES.flatMap((type) =>
    (TRANSLATABLE_FIELD_TYPES.includes(type) ? [true, false] : [false]).map((translatable) => ({
      type,
      translatable,
    })),
  );

  it.each(cases)(
    'no screen or export fails with them: $type, translatable $translatable',
    async ({ type, translatable }) => {
      const options = type === 'select' ? { options: [{ id: 'a', label: { en: 'A' } }] } : {};
      // One field per role the screens treat apart; `constructor` is a valid id and also a name of every object.
      const fields = [
        field('constructor', type, { translatable, role: 'title', ...options }),
        field('period', type, { translatable, role: 'period', ...options }),
        field('tags', type, { translatable, role: 'tags', ...options }),
        field('other', type, { translatable, ...options }),
      ];
      const values = (value: unknown) => ({ constructor: value, period: value, tags: value, other: value });
      const doc = cvWith(fields, [
        ...WRONG.map((value, i) => item(`i${String(i)}`, values(value))),
        item('none', {}),
      ]);
      const cv = resolved(doc);
      validateContent(doc);
      translationGaps(doc);
      matchOffer(doc, doc.variants[0]!, 'A text about one thing');
      computeReadiness({ doc, variant: doc.variants[0]!, cv, theme: theme.manifest });
      runAtsChecks({ cv, theme: theme.manifest });
      const written = [
        renderHtml(cv, theme, { fontFaces: '' }),
        renderMarkdown(cv),
        renderPlainText(cv),
        JSON.stringify(toJsonResume(cv)),
      ].join('\n');
      expect(written).not.toMatch(/\[object Object\]|\bundefined\b|\bNaN\b|function Object/);
      await renderDocx(cv, theme, { deflate: (data) => new Uint8Array(deflateSync(data)) });
      for (const to of FIELD_TYPES) planFieldTypeChange(doc, 's', 'other', to);
    },
  );

  it('a language code that no language has still shows its dates', () => {
    expect(formatPartialDate('2024-03', 'fr-12')).toMatch(/2024/);
    expect(formatPartialDate('2024-03', 'fr')).toBe('mars 2024');
  });

  it('a placeholder named like something every object has is just an unknown one', () => {
    const doc = cvWith([field('t', 'text')], [item('i', { t: 'x' })], (d) => {
      d.metadata.title = { en: 'CV {constructor}' };
    });
    expect(variantMetadata(doc, doc.variants[0]!, 'en').title).toBe('CV {constructor}');
    const ctx = { name: 'Ana', variant: 'V', locale: 'en', theme: 't', ext: 'pdf' };
    expect(renderFilename('CV_{constructor}_{nombre}', ctx)).toBe('CV_Ana.pdf');
  });
});

describe('labels, however long', () => {
  const paragraph = 'Led the migration of the test suite. '.repeat(20).trim();

  it('a long text turned into a list of options is still a CV the app can save, whole', () => {
    const doc = cvWith([field('t', 'longText')], [item('i', { t: paragraph })]);
    const changed = changeFieldType(doc, 's', 't', 'select').doc;
    expect(parseDocument(changed).ok).toBe(true);
    expect(resolved(changed).sections[0]!.items[0]!.fields[0]!.text).toBe(paragraph);
  });

  it('beside thousands of values, they do not add up to more than an export can hold', () => {
    const label = { en: 'x'.repeat(2_000_000) };
    const items = Array.from({ length: 1000 }, (_, i) => item(`i${String(i)}`, { n: 1, o: 'a' }));
    const doc = cvWith(
      [field('n', 'number', { label }), field('o', 'select', { options: [{ id: 'a', label }] })],
      items,
    );
    let length = 0;
    expect(
      took(() => {
        for (const { fields } of resolved(doc).sections[0]!.items)
          for (const f of fields) length += f.label.length + f.text.length;
      }),
    ).toBeLessThan(SOON);
    expect(length).toBeLessThan(MAX_DOCUMENT_BYTES);
  });

  it('nor cost more than reading them once when they are blank in every language', () => {
    const blank = ' '.repeat(40_000);
    const label = Object.fromEntries(
      Array.from({ length: 99 }, (_, i) => [`aa-${String(i).padStart(3, '0')}`, blank]),
    );
    const items = Array.from({ length: 1000 }, (_, i) => item(`i${String(i)}`, { n: 1 }));
    const doc = cvWith([field('n', 'number', { label })], items);
    expect(took(() => resolved(doc))).toBeLessThan(SOON);
  });
});

describe('texts that multiply', () => {
  const items = (n: number, text: string) =>
    Array.from({ length: n }, (_, i) => item(`i${String(i)}`, { t: text }));

  it('a run of dots, against a job offer', () => {
    const doc = cvWith(
      [field('t', 'text', { role: 'title' })],
      [item('i', { t: `a${'.'.repeat(200_000)}b` })],
    );
    expect(took(() => matchOffer(doc, doc.variants[0]!, 'Python developer'))).toBeLessThan(SOON);
  });

  it('hidden items, against every term of an offer in every variant', () => {
    const offer = Array.from({ length: 40 }, (_, i) => `term${String(i)} tool${String(i)}`).join('. ');
    const doc = cvWith([field('t', 'text')], items(1000, 'word '.repeat(200)), (d) => {
      for (const i of d.sections[0]!.items) i.visible = false;
      d.variants = Array.from({ length: 50 }, (_, i) => ({ ...defaultVariant('en'), id: `v${String(i)}` }));
    });
    expect(took(() => [...variantCoverages(doc, offer)])).toBeLessThan(SOON);
    expect(took(() => matchOffer(doc, doc.variants[0]!, offer))).toBeLessThan(SOON);
  });

  it('an offer names some of the hidden items with a term, not thousands, each with a short label', () => {
    const doc = cvWith(
      [field('t', 'text', { role: 'title' })],
      items(1000, `python ${'x'.repeat(4000)}`),
      (d) => {
        for (const i of d.sections[0]!.items) i.visible = false;
      },
    );
    const term = matchOffer(doc, doc.variants[0]!, 'Python').terms.find((t) => t.term === 'python')!;
    expect(term.status).toBe('hidden');
    expect(term.items.length).toBeLessThanOrEqual(20);
    expect(Math.max(...term.items.map((i) => i.label.length))).toBeLessThanOrEqual(200);
  });

  it('a name of separators, in the file names of every variant', () => {
    const ctx = { name: '-'.repeat(500), variant: '.'.repeat(500), locale: 'en', theme: 't', ext: 'pdf' };
    expect(
      took(() => {
        for (let i = 0; i < 1000; i++) renderFilename(`${'{nombre}{variante}'.repeat(12)}b`, ctx);
      }),
    ).toBeLessThan(SOON);
  });

  it('the title of a section, in a JSON Resume that repeats it in every project', () => {
    const doc = cvWith([field('t', 'text', { role: 'title' })], items(1000, 'x'), (d) => {
      d.sections[0]!.title = { en: 'T'.repeat(600_000) };
    });
    expect(JSON.stringify(toJsonResume(resolved(doc))).length).toBeLessThan(MAX_DOCUMENT_BYTES);
  });

  it('a headline of many parts, which some designs put one per line', () => {
    const doc = cvWith([field('t', 'text')], items(1, 'x'), (d) => {
      d.profile.headline = { en: Array.from({ length: 200_000 }, () => 'QA').join(' · ') };
    });
    const { headline, headlineParts } = resolved(doc).profile;
    expect(headlineParts.length).toBeLessThanOrEqual(10);
    expect(headlineParts.join(' · ')).toBe(headline);
  });

  it('the shapes of a rating icon, once per document and without what pads them', () => {
    const icon = ratingIconSchema.parse({
      schemaVersion: 1,
      id: 'tooth',
      name: 'Tooth',
      units: { en: 'teeth' },
      width: 24,
      shapes: [{ d: `M0 0${' L1 1 L2 0'.repeat(900)}${' '.repeat(180_000)}Z`, evenOdd: false }],
    });
    const ratings = Array.from({ length: 100 }, (_, i) => item(`i${String(i)}`, { r: 5.5 }));
    const doc = cvWith([field('r', 'rating', { role: 'rating', max: 10 })], ratings, (d) => {
      d.sections[0]!.type = 'ratedList';
      d.variants[0] = { ...d.variants[0]!, ratingStyle: 'icon', ratingIcon: 'tooth' };
    });
    const cv = resolveCv(doc, doc.variants[0]!, { ratingIcons: [icon] });
    const html = renderHtml(cv, loadTheme('minimal-ats'), { fontFaces: '' });
    expect(html).toContain('class="cv-icons"');
    expect(html.length).toBeLessThan(500_000);
  });

  it('lines × languages, when a field changes its type', () => {
    const text = Object.fromEntries(
      Array.from({ length: 4000 }, (_, i) => [`aa-${i.toString(36).padStart(4, '0')}`, 'x']),
    );
    text.en = 'a\n'.repeat(20_000);
    const doc = cvWith([field('t', 'longText', { translatable: true })], [item('i', { t: text })]);
    expect(took(() => planFieldTypeChange(doc, 's', 't', 'list'))).toBeLessThan(SOON);
  });

  it('dates in a language without a table of months', () => {
    const dates = Array.from({ length: 1000 }, (_, i) =>
      item(
        `i${String(i)}`,
        Object.fromEntries(Array.from({ length: 20 }, (_, f) => [`d${String(f)}`, '2020-01'])),
      ),
    );
    const doc = cvWith(
      Array.from({ length: 20 }, (_, f) => field(`d${String(f)}`, 'date')),
      dates,
      (d) => {
        d.locales = { available: ['fr'], default: 'fr' };
        d.variants = [defaultVariant('fr')];
      },
    );
    expect(took(() => resolved(doc))).toBeLessThan(SOON);
  });
});

describe('the size limit counts the file as it is written', () => {
  it('its last line break included', () => {
    const doc = fixtureDocument();
    const bytes = () => new TextEncoder().encode(JSON.stringify(doc, null, 2)).length;
    doc.profile.name += 'x'.repeat(MAX_DOCUMENT_BYTES - bytes());
    expect(bytes()).toBe(MAX_DOCUMENT_BYTES);
    expect(withinDocumentSize(doc)).toBe(false);
    doc.profile.name = doc.profile.name.slice(0, -1);
    expect(withinDocumentSize(doc)).toBe(true);
  });
});

describe('SA-20261223-27: a stylesheet of the largest size is read at once', () => {
  const MAX = 256 * 1024;
  const fill = (text: string) => text.repeat(Math.floor(MAX / text.length));
  const long = (start: string, run: string, end = '') =>
    fill(`${start}${run.repeat(Math.floor((19_900 - start.length - end.length) / run.length))}${end};`);

  it.each([
    ['zeros in a font size', `.a{${long('font-size:', '0', '12px')}}`],
    ['zeros in a line height', `.a{${long('line-height:', '0', '12px')}}`],
    ['zeros after the point', `.a{${long('font-size:0.', '0', 'x')}}`],
    ['zeros in the font shorthand', `.a{${long(`${'font:'.repeat(200)} `, '0', '1')}}`],
    ['sizes in the font shorthand', `.a{${long('font:'.repeat(200), ' 0a1')}}`],
    ['a background that opens a file and never closes it', `${fill('background:url(data:;')});`],
    ['the same, one in each rule', `.a{${fill('background:url(data:;')})}`],
    ['list markers', `.a{${long('', 'list-style:')}}`],
    ['spaces after a property', `.a{${long('color', ' ', 'x')}}`],
    ['spaces after a token', `.a{${long('color:var(--cv-text)', ' ')}}`],
    ['letters in a token', `.a{${long('background:var(--cv-', 'a-', ')')}}`],
    ['dashes', `.a{${long(' --', 'a')}}`],
    ['spaces inside a url', `.a{${long('url(', ' ', 'x')}}`],
    ['quotes that never close', fill('url("data:a')],
  ])('%s', (_what, css) => {
    // The quickest of three: some of the old rules took little more than this, and a busy computer makes one run slow.
    const runs = [1, 2, 3].map(() => took(() => stylesheetProblems(css)));
    expect(Math.min(...runs)).toBeLessThan(300);
  });
});
