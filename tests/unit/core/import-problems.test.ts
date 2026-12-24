/** What the app says about a file it cannot import, and where in the file it is (ADR 0040). */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { offsetOf, placeAt, syntaxErrorAt } from '@core/import/json-source';
import { PROBLEM_CODES } from '@core/import/problem-codes';
import { MAX_PROBLEMS, sizeProblem, type ImportProblem } from '@core/import/problems';
import { readProject } from '@core/import/read-project';
import { MAX_DOCUMENT_BYTES, type CvDocument } from '@core/model/schema';
import { ipcContract } from '@shared/ipc-contract';
import { IpcChannel } from '@shared/ipc-channels';
import { fixtureDocument, rawFixture } from './helpers';

const FIXTURE = readFileSync(join(__dirname, '../../../fixtures/cv-fixture.json'), 'utf8');

function read(text: string) {
  const result = readProject(text);
  if (result.ok) throw new Error('The file was accepted');
  // What crosses to the window must always fit the contract, or the person would see an internal error instead.
  const reply = { status: 'error', reason: result.reason, message: '', problemCount: result.problemCount };
  const checked = ipcContract[IpcChannel.ProjectImport].response.safeParse({
    ...reply,
    problems: result.problems,
  });
  expect(checked.error && z.prettifyError(checked.error)).toBeUndefined();
  return result;
}

/** Every kind of problem described below, to check the messages against at the end. */
const seen = new Map<string, ImportProblem>();

function first(text: string): ImportProblem {
  const [problem] = read(text).problems;
  if (!problem) throw new Error('No problem was described');
  seen.set(problem.code, problem);
  return problem;
}

describe('a file that is not JSON', () => {
  it.each([
    ['truncated', '{\n  "a": "x",\n  "b": [1, 2', 3, 13],
    ['truncated', '{ "a": "x', 1, 10],
    ['truncated', '', 1, 1],
    ['extraComma', '{\n  "a": 1,\n}', 3, 1],
    ['extraComma', '{ "a": [1, 2, ] }', 1, 15],
    ['missingComma', '{\n  "a": "x"\n  "b": 2\n}', 3, 3],
    ['missingComma', '[{ "a": 1 } { "a": 2 }]', 1, 13],
    ['missingComma', '{ "a": true "b": 1 }', 1, 13],
    ['innerQuote', '{ "a": "They said "hello" to me" }', 1, 20],
    ['quotes', "{ 'a': 1 }", 1, 3],
    ['quotes', '{ "a": “x” }', 1, 8],
    ['comment', '{\n  // my jobs\n  "a": 1 }', 2, 3],
    ['lineBreak', '{ "a": "one\ntwo" }', 1, 12],
    ['lineBreak', '{\n  "name": "Ana,\n  "email": "a"\n}', 2, 16],
    ['tab', '{ "a": "one\ttwo" }', 1, 12],
    ['textBefore', '```json\n{ "a": 1 }\n```', 1, 1],
    ['textBefore', '\n\nHere is your CV:\n{ "a": 1 }', 3, 1],
    ['textAfter', '{ "a": 1 }\n```\n', 2, 1],
    ['encoding', '\uFFFD\uFFFD{\0"\0a\0"\0:\0', 1, 1],
    ['backslash', '{ "a": "C:\\Users" }', 1, 11],
    ['syntax', '{ "a": NaN }', 1, 8],
    ['textAfter', '{ "a": 1 } }', 1, 12],
  ])('%s: %j', (code, text, line, column) => {
    expect(() => JSON.parse(text) as unknown).toThrow();
    expect(first(text)).toMatchObject({ code, line, column });
  });

  it('counts lines the same with every kind of line break, and without the byte order mark', () => {
    for (const br of ['\n', '\r\n', '\r']) {
      expect(first(`\uFEFF{${br}  "a": 1,${br}}`)).toMatchObject({ code: 'extraComma', line: 3, column: 1 });
    }
  });

  it('shows the line where it is, and only a piece of a very long one', () => {
    expect(first('{\n  "name": "Ana"\n  "phone": "555-0100"\n}').excerpt).toBe('"phone": "555-0100"');
    const long = `{ "a": "${'x'.repeat(5000)}", "b": 'y' }`;
    const { excerpt } = first(long);
    expect(excerpt).toContain(`"b": 'y' }`);
    expect(excerpt?.length).toBeLessThanOrEqual(120);
    expect(first('{ "a": 1,\n}').excerpt).toBeUndefined(); // a lone bracket says nothing
  });

  it('agrees with JSON.parse about what is JSON, however it is damaged', () => {
    let seed = 7;
    const random = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
    const sound = '{"a":[1,-2.5e+3,true,null,"x\\n\\u00e1"],"b":{"c":{},"d":[]},"e":"é😀"}';
    const pieces = Array.from('"{}[],:\\01-.etn \n\t\u0001u/\u2028\u00a0\ufeff');
    for (let i = 0; i < 5000; i += 1) {
      let text = sound;
      for (let edits = 1 + random(3); edits > 0; edits -= 1) {
        const at = random(text.length + 1);
        text = text.slice(0, at) + (pieces[random(pieces.length * 2)] ?? '') + text.slice(at + random(3));
      }
      let valid = true;
      try {
        JSON.parse(text);
      } catch {
        valid = false;
      }
      expect([text, syntaxErrorAt(text) === null]).toEqual([text, valid]);
    }
  });

  it('finds every value of a file', () => {
    let values = 0;
    const walk = (value: unknown, path: (string | number)[]) => {
      values += 1;
      const at = offsetOf(FIXTURE, path);
      if (typeof value !== 'object' || value === null) {
        expect([path, FIXTURE.startsWith(JSON.stringify(value), at)]).toEqual([path, true]);
        return;
      }
      expect(FIXTURE[at]).toBe(Array.isArray(value) ? '[' : '{');
      for (const [key, child] of Array.isArray(value) ? value.entries() : Object.entries(value)) {
        walk(child, [...path, key]);
      }
    };
    walk(JSON.parse(FIXTURE), []);
    expect(values).toBeGreaterThan(300);
  });
});

describe('a file that is JSON but not a project', () => {
  /** The fixture's own text with one piece changed, so the line can be checked against it. */
  function changed(from: string, to: string) {
    const at = FIXTURE.indexOf(from);
    expect(at).toBeGreaterThan(-1);
    const text = FIXTURE.slice(0, at) + to + FIXTURE.slice(at + from.length);
    return { text, ...placeAt(text, at) };
  }

  it('names the entry, the field, the line and what is expected', () => {
    const start = (rawFixture() as { experience: { start: string; company: Record<string, string> }[] })
      .experience[1];
    if (!start) throw new Error('The fixture needs two jobs');
    const from = `"start": "${start.start}"`;
    const { text, line, excerpt } = changed(from, '"start": "03/2024"');
    const problem = first(text);
    expect(problem).toMatchObject({ code: 'date', params: { value: '03/2024' }, line, excerpt });
    expect(problem.excerpt).toContain('"start": "03/2024"');
    expect(problem.where[0]).toEqual({ key: 'experience' });
    expect(problem.where[1]?.key).toBe(2);
    expect(problem.where[1]?.name).toBeTruthy();
    expect(problem.where[2]).toEqual({ key: 'start' });
  });

  const v1 = (change: (doc: Record<string, never>) => void) => {
    const doc = rawFixture() as Record<string, never>;
    change(doc);
    return first(JSON.stringify(doc, null, 2));
  };
  const v3 = (change: (doc: CvDocument) => void) => {
    const doc = fixtureDocument();
    change(doc);
    return first(JSON.stringify(doc, null, 2));
  };
  const put = (value: unknown) => value as never;

  it.each<[string, () => ImportProblem, object]>([
    [
      'a field that is not there',
      () => v1((d) => delete (put(d.person) as { name?: string }).name),
      { code: 'missing', params: { value: 'name' } },
    ],
    [
      'the wrong kind of value',
      () => v1((d) => (d.experience = put('x'))),
      { code: 'type', params: { expected: 'list', found: 'text' } },
    ],
    [
      'a text without its languages',
      () => v3((d) => (d.sections[0]!.title = put('Jobs'))),
      { code: 'perLanguage' },
    ],
    [
      'a list without its languages',
      () => v1((d) => ((put(d.metadata) as { keywords: unknown }).keywords = 'qa, testing')),
      { code: 'listPerLanguage' },
    ],
    [
      'a text where the values of an item go: no language is missing there',
      () => v3((d) => (d.sections[0]!.items[0]!.values = put('My summary'))),
      { code: 'type', params: { expected: 'object', found: 'text' } },
    ],
    [
      'a job that has not ended',
      () => v1((d) => ((put(d.experience) as { end: unknown }[])[0]!.end = 'Present')),
      { code: 'endDate', params: { value: 'Present' } },
    ],
    [
      'a language of a property',
      () => v3((d) => (d.metadata.customProperties = [{ id: 'a', key: 'k', value: { en: put(5) } }])),
      {
        code: 'type',
        params: { expected: 'text', found: 'number' },
        where: [
          { key: 'metadata' },
          { key: 'customProperties' },
          { key: 1, name: 'a' },
          { key: 'value' },
          { key: 'en' },
        ],
      },
    ],
    [
      'a number too large to be one',
      () => first(FIXTURE.replace(/"rating": [\d.]+/, '"rating": 1e999')),
      { code: 'other' },
    ],
    [
      'a list where one word goes',
      () => v1((d) => ((put(d.certifications) as { status: unknown }[])[0]!.status = ['completed'])),
      { code: 'type', params: { expected: 'text', found: 'list' } },
    ],
    [
      'a rating out of 100, in the first formats',
      () => v1((d) => ((put(d.skills) as { max: number }[])[0]!.max = 100)),
      {
        code: 'tooHigh',
        params: { value: '100', max: 10 },
        where: [{ key: 'skills' }, { key: 1 }, { key: 'max' }],
      },
    ],
    [
      'a repeated language, in the first formats',
      () => v1((d) => (d.locales = put(['en', 'es', 'en']))),
      { code: 'duplicate', params: { value: 'en' }, where: [{ key: 'locales' }, { key: 3 }] },
    ],
    [
      'an unknown language',
      () => v3((d) => (d.sections[0]!.title = { español: 'x' })),
      { code: 'locale', params: { value: 'español' } },
    ],
    [
      'an option that does not exist',
      () => v3((d) => (d.sections[0]!.type = put('jobs'))),
      { code: 'option', params: { value: 'jobs' } },
    ],
    [
      'a misspelled key',
      () => v3((d) => (d.sections[0] = put({ ...d.sections[0], itms: [] }))),
      { code: 'unknownKey', params: { value: 'itms' } },
    ],
    [
      'an identifier with spaces',
      () => v3((d) => (d.sections[0]!.id = 'My Jobs')),
      { code: 'id', params: { value: 'My Jobs' } },
    ],
    [
      'a repeated identifier',
      () => v3((d) => (d.sections[1]!.id = d.sections[0]!.id)),
      { code: 'duplicate' },
    ],
    [
      'a main language not in the list',
      () => v3((d) => (d.locales.default = 'fr')),
      { code: 'defaultLocale', params: { value: 'fr' } },
    ],
    ['no variant at all', () => v3((d) => (d.variants = [])), { code: 'tooFew' }],
    ['a name that is empty', () => v3((d) => (d.variants[0]!.name = '')), { code: 'empty' }],
    [
      'a name that is too long',
      () => v3((d) => (d.variants[0]!.name = 'x'.repeat(81))),
      { code: 'tooLong', params: { count: 81, max: 80 } },
    ],
    [
      'a number out of range',
      () => v3((d) => (d.ratingLevels[0]!.min = 9)),
      { code: 'tooHigh', params: { value: '9', max: 5 } },
    ],
    [
      'a number with decimals',
      () => v3((d) => (d.sections[0]!.fields[0]!.max = 4.5)),
      { code: 'whole', params: { value: 4.5 } },
    ],
    [
      'a property that is neither text nor texts',
      () => v3((d) => (d.metadata.customProperties = [{ id: 'a', key: 'k', value: put(4) }])),
      { code: 'type', params: { expected: 'text', found: 'number' } },
    ],
    [
      'a number below the least',
      () => v3((d) => (d.ratingLevels[0]!.min = -1)),
      { code: 'tooLow', params: { value: '-1', min: 0 } },
    ],
    [
      'a date field to translate',
      () =>
        v3(
          (d) =>
            (d.sections[0]!.fields = [{ ...d.sections[0]!.fields[0]!, type: 'date', translatable: true }]),
        ),
      { code: 'notTranslatable', params: { value: 'date' } },
    ],
    [
      'a list to choose from without choices',
      () =>
        v3(
          (d) =>
            (d.sections[0]!.fields = [{ ...d.sections[0]!.fields[0]!, type: 'select', translatable: false }]),
        ),
      { code: 'noOptions' },
    ],
    [
      'a section of links without a link',
      () => v3((d) => (d.sections[0]!.type = 'links')),
      { code: 'needsField', params: { value: 'url' } },
    ],
    [
      'too many of something',
      () =>
        v3(
          (d) =>
            (d.sections[0]!.items = Array.from({ length: 1001 }, (_, i) => ({
              id: `i${String(i)}`,
              visible: true,
              values: {},
            }))),
        ),
      { code: 'tooMany', params: { count: 1001, max: 1000 } },
    ],
    [
      'too many languages',
      () =>
        v3(
          (d) =>
            (d.sections[0]!.title = Object.fromEntries(
              Array.from({ length: 101 }, (_, i) => [`aa-${String(100 + i)}`, '']),
            )),
        ),
      { code: 'tooManyLanguages', params: { count: 101, max: 100 } },
    ],
    [
      'groups inside groups',
      () =>
        v3(
          (d) => (d.sections[0]!.items[0]!.values.x = JSON.parse('['.repeat(40) + ']'.repeat(40)) as unknown),
        ),
      { code: 'tooDeep', params: { max: 32 } },
    ],
    ['no version', () => first('{ "person": {} }'), { code: 'version', line: 1 }],
    [
      'a newer version',
      () => first('{\n  "schemaVersion": 99\n}'),
      { code: 'newerVersion', params: { found: 99, max: 3 }, line: 2 },
    ],
    [
      'a list instead of a project',
      () => first('[1]'),
      { code: 'type', params: { expected: 'object', found: 'list' } },
    ],
    [
      'a JSON Resume with a wrong value',
      () => first('{ "basics": {\n "name": 4 } }'),
      { code: 'type', line: 2, where: [{ key: 'basics' }, { key: 'name' }] },
    ],
  ])('%s', (_what, problem, expected) => {
    const found = problem();
    expect(found).toMatchObject(expected);
    expect(found.line).toBeGreaterThan(0);
  });

  it('points at the section that has the most', () => {
    const doc = fixtureDocument();
    const [section] = doc.sections;
    const items = (n: number) =>
      Array.from({ length: n }, (_, i) => ({ id: `i${String(i)}`, visible: true, values: {} }));
    doc.sections = Array.from({ length: 12 }, (_, i) => ({
      ...section!,
      id: `s${String(i)}`,
      items: items(i === 7 ? 1000 : 900),
    }));
    const problem = first(JSON.stringify(doc));
    expect(problem).toMatchObject({
      code: 'tooManyItems',
      params: { count: 10_900, max: 10_000, here: 1000 },
    });
    expect(problem.where.map((step) => step.key)).toEqual(['sections', 8]);
  });

  it('counts what the values hold, not only the items', () => {
    const doc = fixtureDocument();
    doc.sections[2]!.items[0]!.values.x = Array.from({ length: 50_000 }, () => 0);
    expect(first(JSON.stringify(doc))).toMatchObject({
      code: 'tooManyValues',
      params: { max: 50_000 },
      where: [{ key: 'sections' }, { key: 3 }],
    });
  });

  it('says what weighs most in a file that is too large', () => {
    const doc = rawFixture() as { experience: { bullets: unknown[] }[] };
    doc.experience[1]!.bullets = [{ en: 'x'.repeat(MAX_DOCUMENT_BYTES) }];
    const text = JSON.stringify(doc, null, 2);
    const problem = first(text);
    expect(problem).toMatchObject({ code: 'tooLargeHere', params: { size: 5.1, max: 5, percent: 99 } });
    expect(problem.where.map((step) => step.key)).toEqual(['experience', 2, 'bullets', 1, 'en']);
    expect(sizeProblem(text.length, text).problems[0]).toEqual(problem);
    // Nothing stands out, or the file is not even JSON: only the sizes.
    expect(sizeProblem(9e6, `[${'"x",'.repeat(1000)}"x"]`).problems[0]).toMatchObject({
      code: 'tooLarge',
      params: { size: 8.6 },
    });
    const [plain] = sizeProblem(9e6, '{').problems;
    expect(plain).toMatchObject({ code: 'tooLarge' });
    if (plain) seen.set(plain.code, plain);
  });

  it('lists ten problems at most, from top to bottom, and counts the rest', () => {
    const doc = rawFixture() as { person: { name: unknown }; experience: { start: string }[] };
    doc.experience = Array.from({ length: 25 }, () => ({ ...doc.experience[0]!, start: 'May 2024' }));
    doc.person.name = 4;
    const { problems, problemCount } = read(JSON.stringify(doc, null, 2));
    expect(problems).toHaveLength(MAX_PROBLEMS);
    expect(problemCount).toBe(26);
    const lines = problems.map((p) => p.line ?? 0);
    expect(lines).toEqual([...lines].sort((a, b) => a - b));
  });

  it("gives the file's own names when the project is not written like the file", () => {
    // A seed and a JSON Resume are turned into sections before what they hold is counted.
    const seed = rawFixture() as { skills: object[]; experience: { bullets: object[] }[] };
    const [skill] = seed.skills;
    seed.skills = Array.from({ length: 1001 }, (_, i) => ({ ...skill, id: `s${String(i)}` }));
    expect(first(JSON.stringify(seed))).toMatchObject({
      code: 'tooMany',
      params: { count: 1001, max: 1000 },
      where: [{ key: 'skills' }],
    });

    const jobs = rawFixture() as { experience: { bullets: object[] }[] };
    jobs.experience[1]!.bullets = Array.from({ length: 30_000 }, () => ({ en: 'x' }));
    const text = JSON.stringify(jobs, null, 1);
    const line = text.slice(0, text.indexOf('"experience"')).split('\n').length;
    expect(first(text)).toMatchObject({ code: 'tooManyValues', where: [{ key: 'experience' }], line });

    const highlights = Array.from({ length: 1000 }, () => 'x');
    const work = Array.from({ length: 60 }, (_, i) => ({ name: `Company ${String(i)}`, highlights }));
    const resume = first(JSON.stringify({ basics: { name: 'Ana' }, work }, null, 1));
    expect(resume).toMatchObject({ code: 'tooManyValues', where: [{ key: 'work' }], line: 5 });
  });

  it('never speaks of what the app added to the file', () => {
    const doc = fixtureDocument() as unknown as Record<string, unknown>;
    delete doc.variants;
    doc.schemaVersion = 2;
    doc.locales = { available: ['en', 'es', 'pt'], default: 'english' };
    const { problems } = read(JSON.stringify(doc, null, 2));
    expect(problems.map((p) => p.where[0]?.key)).not.toContain('variants');
    expect(problems[0]).toMatchObject({ code: 'locale', where: [{ key: 'locales' }, { key: 'default' }] });
  });

  it('counts the lines before a file that starts with empty ones', () => {
    expect(first('\n\n\n[ {} ]')).toMatchObject({ code: 'type', line: 4, column: 1 });
    expect(placeAt('\n{', 0)).toMatchObject({ line: 1, column: 1 });
  });

  it('points at the copy that weighs, when a key is repeated', () => {
    const photo = 'x'.repeat(MAX_DOCUMENT_BYTES);
    const text = `{ "schemaVersion": 3,\n"photo": "${photo}",\n"photo": "small" }`;
    expect(sizeProblem(text.length, text).problems[0]).toMatchObject({ code: 'tooLargeHere', line: 2 });
  });

  it('says once that an identifier is empty', () => {
    const doc = fixtureDocument();
    doc.sections[0]!.id = '';
    expect(read(JSON.stringify(doc)).problems.map((p) => p.code)).toEqual(['empty']);
  });

  it('gives the right line for a wrong value anywhere in the file', () => {
    const MARK = 987_654_321.5;
    let refused = 0;
    const check = (whole: unknown, path: (string | number)[]) => {
      const doc = structuredClone(whole) as Record<string | number, unknown>;
      let parent = doc;
      for (const step of path.slice(0, -1)) parent = parent[step] as typeof parent;
      const old = parent[path.at(-1) ?? ''];
      parent[path.at(-1) ?? ''] = typeof old === 'number' ? String(MARK) : MARK;
      const text = JSON.stringify(doc, null, 2);
      const result = readProject(text);
      if (result.ok) return;
      refused += 1;
      const line = text.slice(0, text.indexOf(String(MARK))).split('\n').length;
      if (path[0] === 'schemaVersion') return;
      expect([path, result.problems.map((p) => p.line)]).toEqual([path, expect.arrayContaining([line])]);
    };
    const walk = (whole: unknown, value: unknown, path: (string | number)[]) => {
      if (path.length > 0) check(whole, path);
      if (typeof value !== 'object' || value === null) return;
      const entries = Array.isArray(value) ? [...value.entries()].slice(0, 2) : Object.entries(value);
      for (const [key, child] of entries) walk(whole, child, [...path, key]);
    };
    for (const doc of [rawFixture(), fixtureDocument()]) walk(doc, doc, []);
    expect(refused).toBeGreaterThan(300);
  });

  it('takes no more than a moment with a file made to be slow', { timeout: 20_000 }, () => {
    const slow = {
      deep: '{"a":'.repeat(800_000),
      issues: `{"schemaVersion":1,"defaultLocale":"en","locales":[${'1,'.repeat(200_000)}1],"person":{"name":""}}`,
      keys: `{"schemaVersion":1,"x":{${Array.from({ length: 300_000 }, (_, i) => `"k${String(i)}":0`).join()}}}`,
      nested: `{"schemaVersion":3,"a":${'['.repeat(5000)}${']'.repeat(5000)}}`,
      nestedWord: FIXTURE.replace(/"status": "\w+"/, `"status": ${'['.repeat(5000)}${']'.repeat(5000)}`),
      languages: FIXTURE.replace(
        /"headline": {/,
        `$&${Array.from({ length: 100_000 }, (_, i) => `"x ${String(i)}":""`).join()},`,
      ),
    };
    for (const [name, text] of Object.entries(slow)) {
      // The quicker of two: a busy computer makes one run slow. The limit leaves room for the coverage counters,
      // which make this three to four times slower than the app; what it must catch takes minutes.
      const runs = [1, 2].map(() => {
        const started = performance.now();
        read(text);
        return performance.now() - started;
      });
      expect([name, Math.min(...runs) < 5000]).toEqual([name, true]);
    }
    // One that is too large is read only to say what weighs most in it.
    const lists = '['.repeat(1_000_000) + ']'.repeat(1_000_000);
    const started = performance.now();
    expect(sizeProblem(lists.length, lists).problemCount).toBe(1);
    expect(performance.now() - started).toBeLessThan(5000);
  });
});

describe('the messages', () => {
  it.each(['en', 'es', 'pt'])(
    '%s has one for every problem, with only what the problem gives',
    (language) => {
      const file = join(__dirname, `../../../src/renderer/src/i18n/locales/${language}.json`);
      const { code } = (
        JSON.parse(readFileSync(file, 'utf8')) as { importProblem: { code: Record<string, string> } }
      ).importProblem;
      expect(Object.keys(code).sort()).toEqual([...PROBLEM_CODES].sort());
      for (const [name, { params }] of seen) {
        const asked = [...(code[name] ?? '').matchAll(/{{(\w+)/g)].map((m) => m[1] ?? '');
        expect([name, asked.filter((key) => !Object.hasOwn(params, key))]).toEqual([name, []]);
      }
      expect(PROBLEM_CODES.filter((c) => !seen.has(c))).toEqual([]);
    },
  );
});
