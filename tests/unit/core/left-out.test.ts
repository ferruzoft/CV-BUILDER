/** What an accepted file had that did not reach the CV, said with its place (ADR 0042). */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { jsonResumeSchema } from '@core/export/json-resume';
import { similarKey } from '@core/import/similar-key';
import { LEFT_OUT_CODES } from '@core/import/problem-codes';
import { MAX_PROBLEMS } from '@core/import/problems';
import { readProject } from '@core/import/read-project';
import { seedV1Schema } from '@core/migrations/v1-seed';
import { ipcContract } from '@shared/ipc-contract';
import { IpcChannel } from '@shared/ipc-channels';
import { fixtureDocument, rawFixture } from './helpers';

const ROOT = join(__dirname, '../../..');
const file = (path: string) => readFileSync(join(ROOT, path), 'utf8');

function accept(content: unknown) {
  const text = typeof content === 'string' ? content : JSON.stringify(content, null, 2);
  const read = readProject(text);
  if (!read.ok) throw new Error(`The file was refused: ${read.message}`);
  const { document, fromVersion, format, leftOut } = read;
  // What crosses to the window must always fit the contract, or the import would end in an internal error.
  const reply = { status: 'imported', document, fromVersion, format, backupFile: null, leftOut };
  const checked = ipcContract[IpcChannel.ProjectImport].response.safeParse(reply);
  expect(checked.error && z.prettifyError(checked.error)).toBeUndefined();
  return { ...read, text };
}

type Any = Record<string, unknown>;
const seed = () => rawFixture() as Any & Record<'experience' | 'skills', Any[]> & { person: Any };
const resume = (more: Any) => ({ basics: { name: 'Ana' }, ...more });
const lineOf = (text: string, piece: string) => text.slice(0, text.indexOf(piece)).split('\n').length;

describe('what a seed had that was not imported', () => {
  it('says nothing of a file that was used whole, nor of the notes in it', () => {
    for (const path of ['fixtures/cv-fixture.json', 'fixtures/json-resume-fixture.json']) {
      expect([path, accept(file(path)).leftOut]).toEqual([path, { items: [], count: 0 }]);
    }
    const doc = {
      ...seed(),
      _todo: 'ask Ana',
      '//': 'draft 3',
      hobbies: [],
      awards: {},
      extra: ' ',
      no: null,
    };
    doc.experience[0]!.visible = true; // as it is without it
    expect(accept(doc).leftOut.count).toBe(0);
    expect(accept(fixtureDocument()).leftOut.count).toBe(0);
  });

  it('names the key, its line and the one it looks like', () => {
    const { experience, ...doc } = seed();
    const { leftOut, text, document } = accept({ ...doc, experiencia: experience });
    expect(document.sections.find((s) => s.id === 'experience')?.items).toEqual([]);
    expect(leftOut).toMatchObject({
      count: 1,
      items: [
        {
          code: 'similar',
          params: { value: 'experiencia', similar: 'experience', count: 1 },
          where: [{ key: 'experiencia' }],
          line: lineOf(text, '"experiencia"'),
          column: 3,
        },
      ],
    });
  });

  it('tells a key once when many entries have it, at the first', () => {
    const doc = seed();
    for (const job of doc.experience) job.tecnologias = ['Playwright'];
    for (const job of doc.experience) delete job.stack;
    doc.experience[1]!.visible = false;
    const { leftOut, text } = accept(doc);
    expect(leftOut.items.map(({ code, params }) => [code, params])).toEqual([
      ['similar', { value: 'tecnologias', similar: 'stack', count: doc.experience.length }],
      ['unknown', { value: 'visible', count: 1 }],
    ]);
    expect(leftOut.items[0]).toMatchObject({
      where: [{ key: 'experience' }, { key: 1, name: expect.any(String) as string }, { key: 'tecnologias' }],
      line: lineOf(text, '"tecnologias"'),
    });
  });

  it('does not suggest a key that the file already uses', () => {
    const doc = seed();
    const [item] = accept({ ...doc, experiences: doc.experience }).leftOut.items;
    expect(item).toMatchObject({ code: 'unknown', params: { value: 'experiences' } });
    const empty = accept({ ...doc, experience: [], experiences: doc.experience }).leftOut.items[0];
    expect(empty).toMatchObject({ code: 'similar', params: { similar: 'experience' } });
  });

  it('says that only the first skill gives the highest rating', () => {
    const doc = seed();
    doc.skills[0]!.max = 5;
    doc.skills[1]!.max = 5;
    doc.skills[2]!.max = 10;
    expect(accept(doc).leftOut.items).toMatchObject([
      {
        code: 'unused',
        params: { value: 'max', count: 1 },
        where: [{ key: 'skills' }, { key: 3 }, { key: 'max' }],
      },
    ]);
  });

  it('tells what is written twice, where JSON keeps only the last', () => {
    const [first, second, ...rest] = seed().experience;
    const { experience, ...doc } = seed();
    const one = JSON.stringify([first]);
    const twice = JSON.stringify(doc).replace(
      /}$/,
      `,\n"experience":${one},\n"experience":${JSON.stringify([second])}}`,
    );
    expect(rest.length + 2).toBe(experience.length);
    const { document, leftOut } = accept(twice);
    expect(document.sections.find((s) => s.id === 'experience')?.items).toHaveLength(1);
    expect(leftOut).toMatchObject({
      count: 1,
      items: [{ code: 'repeated', params: { value: 'experience', count: 1 }, line: 2, column: 1 }],
    });
    // The same in the app's own format: told once for each kind of place (a section, an entry of one), and counted.
    const own = JSON.stringify(fixtureDocument());
    const visible = accept(own.replaceAll('"visible":true', '"visible":false,"visible":true')).leftOut.items;
    for (const item of visible) {
      expect(item).toMatchObject({ code: 'repeated', params: { value: 'visible' } });
    }
    expect(visible.length).toBeLessThan(MAX_PROBLEMS);
    const all = visible.reduce((sum, { params }) => sum + Number(params.count), 0);
    expect(all).toBe(own.split('"visible":true').length - 1);
  });

  it('says nothing of a copy that loses nothing, nor inside what is told already', () => {
    const from = (start: string) => {
      const { items } = accept(JSON.stringify(seed()).replace('{', `{${start}`)).leftOut;
      return items.map(({ code, params }) => [code, params.value]);
    };
    expect(from('"summary":null,"skills":[ ],"defaultLocale": "" , "schemaVersion": 1 ,')).toEqual([]);
    expect(from('"//":"a","//":"b","$comment":{"a":1,"a":2},')).toEqual([]);
    expect(from('"hobbies":{"a":1,"a":2},"hobbies":{"a":3,"a":4},')).toEqual([['unknown', 'hobbies']]);
    // Only the outer one: the inner one went with it.
    expect(from('"person":{"name":"A","name":"B"},')).toEqual([['repeated', 'person']]);
  });

  it('tells it also in an entry when another one has the same key left out for another reason', () => {
    const work =
      '[{"name":"A","startDate":"March 2020"},\n{"name":"B","startDate":"2015","startDate":"2016"}]';
    const { items } = accept(`{"basics":{"name":"Ana"},"work":${work}}`).leftOut;
    expect(items.map(({ code, line }) => [code, line])).toEqual([
      ['date', 1],
      ['repeated', 2],
    ]);
  });

  it('lists ten at most, in the order of the file, and counts the rest', () => {
    const many = Object.fromEntries(Array.from({ length: 25 }, (_, i) => [`own${String(i)}`, i + 1]));
    const { leftOut } = accept({ ...many, ...seed() });
    expect(leftOut.count).toBe(25);
    expect(leftOut.items).toHaveLength(MAX_PROBLEMS);
    expect(leftOut.items.map(({ line }) => line)).toEqual(Array.from({ length: 10 }, (_, i) => i + 2));
  });

  it('takes no more than a moment with a file made to be slow', { timeout: 20_000 }, () => {
    const whole = JSON.stringify(seed());
    const many = (n: number, make: (i: number) => string) =>
      Array.from({ length: n }, (_, i) => make(i)).join();
    const long = 'k'.repeat(200_000);
    // Looked for in the link, it fails at the middle in every place (SA-20261224-34).
    const profile = {
      network: 'X',
      username: `${'a'.repeat(100_000)}b${'a'.repeat(100_000)}`,
      url: `https://example.com/${'a'.repeat(500_000)}`,
    };
    const slow = {
      username: JSON.stringify(resume({ basics: { name: 'Ana', profiles: [profile] } })),
      keys: whole.replace('{', `{${many(50_000, (i) => `"k${String(i)}":1`)},`),
      deep: whole.replace('{', `{"x":${'{"a":1,"a":'.repeat(4000)}1${'}'.repeat(4000)},`),
      copies: whole.replace('"person":{', `$&${many(50_000, () => '"phone":"1"')},`),
      nested: whole.replace('"person":{', `"person":{${many(5000, () => '"links":[{"a":1,"a":2}]')}},$&`),
      longParent: `{"basics":{"name":"Ana"},"meta":{"${long}":{${many(20_000, () => '"a":1')}}}}`,
      longParents: `{"basics":{"name":"Ana"},"${long}":{${many(5000, (i) => `"b${String(i)}":{"a":1,"a":2}`)}}}`,
    };
    for (const [name, text] of Object.entries(slow)) {
      const started = performance.now();
      const read = readProject(text);
      expect([name, read.ok, performance.now() - started < 3000]).toEqual([name, true, true]);
    }
  });
});

describe('what a JSON Resume had that was not imported', () => {
  it('names the parts and the keys the app has no place for', () => {
    const { leftOut } = accept(
      resume({
        $schema: 'https://example.org/schema.json',
        skills: [
          { name: 'SQL', level: 'Advanced', keywords: ['joins'] },
          { name: 'Git', level: 'Ninja', keywords: ['rebase'] },
        ],
        interests: [{ name: 'Chess' }],
        meta: { version: 'v1.0.0', lastModified: '2026-01-01' },
      }),
    );
    expect(leftOut.items.map(({ code, params }) => [code, params.value, params.count])).toEqual([
      ['unused', 'keywords', 2],
      ['level', 'Ninja', 1],
      ['unknown', 'interests', 1],
    ]);
  });

  it('says which dates it could not read, and takes "Present" for what it means', () => {
    const work = [
      { name: 'Acme', position: 'Tester', startDate: 'March 2020', endDate: 'Present' },
      { company: 'Demo', position: 'Tester', startDate: '2019-01-15', endDate: '2020' },
    ];
    const { leftOut, text } = accept(resume({ work }));
    expect(leftOut.items).toMatchObject([
      { code: 'date', params: { value: 'March 2020' }, line: lineOf(text, '"March 2020"') },
      { code: 'similar', params: { value: 'company', similar: 'name' } },
    ]);
  });

  it('says it when only the year of a date is read, and nothing of a day', () => {
    const asked = ['2020-6-1', '2021/06/15', '2020 March', '20210615', '2019-13', '2018 - 2021'];
    const whole = ['2020', ' 2020 ', '2020-06', '2020-06-01', '2020-06-01T10:00:00Z'];
    const work = [...asked, ...whole].map((startDate) => ({ name: 'Acme', startDate }));
    const { items } = accept(resume({ work })).leftOut;
    expect(items.map(({ code, params }) => [code, params.value])).toEqual(asked.map((d) => ['year', d]));
  });

  it('tells two values that it cannot read as two', () => {
    const work = ['March 2020', 'June 2017', 'March 2020'].map((startDate) => ({ name: 'Acme', startDate }));
    const { leftOut } = accept(resume({ work }));
    expect(leftOut.items.map(({ params }) => [params.value, params.count])).toEqual([
      ['March 2020', 2],
      ['June 2017', 1],
    ]);
  });

  it('an end in words is no end, in the three languages', () => {
    const ends = ['Present', 'actualmente', 'A la fecha', 'En curso', 'até hoje'];
    const work = ends.map((endDate) => ({ name: 'Acme', startDate: '2020', endDate }));
    const { leftOut, document } = accept(resume({ work }));
    expect(leftOut.count).toBe(0);
    const jobs = document.sections.find((s) => s.id === 'experience')?.items ?? [];
    expect(jobs.map(({ values }) => values.period)).toEqual(ends.map(() => ({ start: '2020', end: null })));
  });

  it('a profile without a link is told once; a user name that is in the link is in the CV', () => {
    const profiles = [
      { network: 'GitHub', username: 'ana', url: 'https://example.org/ana' },
      { network: 'Chess', username: 'ana64' },
      { username: 'ana65' },
      { network: 'Forum', username: 'someone', url: 'https://example.org/u/7' },
    ];
    const { leftOut, document } = accept({ basics: { name: 'Ana', profiles } });
    expect(document.profile.links).toHaveLength(2);
    expect(leftOut.items.map(({ code, params }) => [code, params.value])).toEqual([
      ['noLink', 'network'],
      ['noLink', 'username'],
      ['unused', 'username'],
    ]);
  });

  it('a level that is the name of something in JavaScript is a level it cannot read', () => {
    const { document, leftOut } = accept(resume({ skills: [{ name: 'SQL', level: 'constructor' }] }));
    const item = document.sections.find((s) => s.id === 'skills')?.items[0];
    expect(item?.values).not.toHaveProperty('rating');
    expect(leftOut.items).toMatchObject([{ code: 'level', params: { value: 'constructor' } }]);
  });
});

describe('everything a file can have is imported or told', () => {
  const t = (en: string) => ({ en });
  const job = (n: string) => ({
    id: `job-${n}`,
    company: t(`Company ${n}`),
    role: t(`Role ${n}`),
    location: t(`Place ${n}`),
    start: `19${n}1`,
    end: `19${n}2`,
    bullets: [t(`Bullet ${n}`)],
    stack: [`Tool ${n}`],
  });
  const wholeSeed = {
    schemaVersion: 1,
    defaultLocale: 'en',
    locales: ['en', 'es'],
    person: {
      name: 'Person',
      headline: t('Headline'),
      location: t('Home'),
      phone: '555-0100',
      email: 'ana@example.org',
      links: [{ label: 'Site', url: 'https://example.org/site' }],
    },
    summary: t('Summary'),
    metadata: {
      title: t('Meta title'),
      subject: t('Meta subject'),
      author: 'Meta author',
      keywords: { en: ['Meta keyword'] },
      description: t('Meta description'),
      customProperties: [{ key: 'Meta key', value: 'Meta value' }],
    },
    skills: [
      { id: 'skill-1', name: t('Skill one'), rating: 7.5, max: 10, visible: false },
      { id: 'skill-2', name: t('Skill two'), rating: 3.5, max: 5, visible: true },
    ],
    skillsExtra: t('More skills'),
    languages: [{ id: 'lang-1', name: t('Language'), level: t('Level'), rating: 4.5 }],
    experience: [job('5')],
    earlierExperience: [job('3')],
    education: [
      {
        id: 'edu-1',
        institution: t('School'),
        degree: t('Degree'),
        location: t('Campus'),
        start: '1911',
        end: '1912',
      },
    ],
    certifications: [
      {
        id: 'cert-1',
        title: t('Certificate'),
        shortTitle: t('Cert'),
        issuer: 'Issuer',
        date: '1921',
        start: '1922',
        end: '1923',
        status: 'completed',
      },
    ],
    achievements: [{ id: 'win-1', text: t('Win') }],
  };
  const past = (n: number) => ({ startDate: `19${String(n)}1-02`, endDate: `19${String(n)}2-03` });
  const wholeResume = {
    basics: {
      name: 'Person',
      label: 'Headline',
      email: 'ana@example.org',
      phone: '555-0100',
      url: 'https://example.org/site',
      summary: 'Summary',
      location: { address: 'Street 1', city: 'City', region: 'Region', countryCode: 'XX' },
      profiles: [{ network: 'Network', username: 'someone', url: 'https://example.org/other' }],
    },
    work: [
      {
        name: 'Company',
        position: 'Role',
        location: 'Place',
        ...past(1),
        summary: 'About',
        highlights: ['Did'],
      },
    ],
    volunteer: [
      { organization: 'Charity', position: 'Helper', ...past(2), summary: 'Helping', highlights: ['Gave'] },
    ],
    education: [{ institution: 'School', area: 'Area', studyType: 'Kind', ...past(3) }],
    skills: [{ name: 'Skill', level: 'Expert', keywords: ['Keyword'] }],
    languages: [{ language: 'Language', fluency: 'Fluency' }],
    certificates: [
      { name: 'Certificate', issuer: 'Issuer', date: '1951-04', url: 'https://example.org/cert' },
    ],
    awards: [{ title: 'Award', awarder: 'Awarder', date: '1961-05', summary: 'For it' }],
    projects: [
      {
        name: 'Project',
        description: 'Described',
        url: 'https://example.org/project',
        ...past(7),
        highlights: ['Built'],
      },
    ],
    meta: { language: 'pt' },
  };
  /** Kept as something else: a level becomes a rating, and these are settings of the file or of the section. */
  const TURNED = new Set(['schemaVersion', 'skills.level', 'skills.visible']);

  /** The keys of the schema that `whole` lacks, so a new one has to be added above. */
  const missingFrom = (type: z.ZodType, whole: unknown, name = ''): string[] => {
    let inner = type;
    while (
      inner instanceof z.ZodOptional ||
      inner instanceof z.ZodNullable ||
      inner instanceof z.ZodDefault
    ) {
      inner = inner.unwrap() as z.ZodType;
    }
    if (inner instanceof z.ZodArray)
      return missingFrom(inner.element as z.ZodType, (whole as unknown[])[0], name);
    if (!(inner instanceof z.ZodObject)) return [];
    return Object.entries(inner.shape as Record<string, z.ZodType>).flatMap(([key, child]) => {
      const value = (whole as Any)[key];
      return value === undefined ? [`${name}${key}`] : missingFrom(child, value, `${name}${key}.`);
    });
  };
  const leaves = (value: unknown, name: string[] = []): [string, string][] =>
    typeof value !== 'object' || value === null
      ? [[name.join('.'), String(value)]]
      : Object.entries(value).flatMap(([key, child]) =>
          leaves(child, Array.isArray(value) ? name : [...name, key]),
        );

  it.each([
    ['seed', seedV1Schema, wholeSeed, ['skills.max']],
    [
      'JSON Resume',
      jsonResumeSchema,
      wholeResume,
      [
        'basics.location.address',
        'basics.profiles.username',
        'skills.keywords',
        'certificates.url',
        'projects.url',
      ],
    ],
  ] as const)('%s', (_, schema, whole, expected) => {
    expect(missingFrom(schema, whole)).toEqual([]);
    const { document, leftOut } = accept(whole);
    const told = leftOut.items.map(({ where }) =>
      where.flatMap(({ key }) => (typeof key === 'string' ? [key] : [])).join('.'),
    );
    expect(told).toEqual(expected);
    const kept = JSON.stringify(document);
    const lost = leaves(whole).filter(
      ([name, value]) => !TURNED.has(name) && !told.includes(name) && !kept.includes(value),
    );
    expect(lost).toEqual([]);
  });
});

describe('the key someone probably meant', () => {
  const SEED = Object.keys(seedV1Schema.shape);
  it.each([
    ['Experience', 'experience'],
    ['experiencia', 'experience'],
    ['experiência', 'experience'],
    ['work', 'experience'],
    ['skils', 'skills'],
    ['sklils', 'skills'],
    ['habilidades', 'skills'],
    ['skills_extra', 'skillsExtra'],
    ['educación', 'education'],
    ['certificaciones', 'certifications'],
    ['idiomas', 'languages'],
    ['resumen', 'summary'],
    ['hobbies', null],
    ['references', null],
    ['publications', null],
    ['ñ', null],
    ['…', null],
  ])('%s → %s', (key, expected) => {
    expect(similarKey(key, SEED)).toBe(expected);
  });

  it('is never made up from a short name', () => {
    expect(similarKey('to', ['id', 'end'])).toBe('end');
    expect(similarKey('in', ['id'])).toBeNull();
    expect(similarKey('hidden', ['visible', 'id'])).toBeNull();
  });
});

describe('the messages', () => {
  it.each(['en', 'es', 'pt'])('%s has one for every reason', (language) => {
    const { leftOut } = JSON.parse(file(`src/renderer/src/i18n/locales/${language}.json`)) as {
      leftOut: { code: Record<string, string> };
    };
    expect(Object.keys(leftOut.code).sort()).toEqual([...LEFT_OUT_CODES].sort());
    for (const [code, text] of Object.entries(leftOut.code)) {
      if (code !== 'noLink') expect(text).toContain('{{value}}');
    }
    expect(leftOut.code.similar).toContain('{{similar}}');
  });
});
