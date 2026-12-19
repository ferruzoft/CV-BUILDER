/**
 * Guards the test fixture itself: it must keep covering the same edge cases as the
 * private seed it replaces in tests (every key and field kind, with fewer items) and must never contain
 * real contact data.
 */
import { describe, expect, it } from 'vitest';
import fixture from '../../fixtures/cv-fixture.json';

interface Dated {
  start?: string;
  end?: string | null;
  date?: string;
}

const datedEntries: Dated[] = [
  ...fixture.experience,
  ...fixture.earlierExperience,
  ...fixture.education,
  ...fixture.certifications,
];

const YEAR = /^\d{4}$/;
const YEAR_MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

describe('cv-fixture.json', () => {
  it('has the same top-level structure as the seed', () => {
    expect(Object.keys(fixture).sort()).toEqual(
      [
        '$comment',
        'achievements',
        'certifications',
        'defaultLocale',
        'earlierExperience',
        'education',
        'experience',
        'languages',
        'locales',
        'metadata',
        'person',
        'schemaVersion',
        'skills',
        'skillsExtra',
        'summary',
      ].sort(),
    );
    expect(fixture.locales).toEqual(['en', 'es', 'pt']);
  });

  it('covers half-star ratings', () => {
    expect(fixture.skills.some((s) => s.rating % 1 === 0.5)).toBe(true);
  });

  it('covers yyyy and yyyy-mm dates', () => {
    const values = datedEntries.flatMap((e) => [e.start, e.end, e.date]).filter((v) => typeof v === 'string');
    expect(values.some((v) => YEAR.test(v))).toBe(true);
    expect(values.some((v) => YEAR_MONTH.test(v))).toBe(true);
    for (const v of values) expect(YEAR.test(v) || YEAR_MONTH.test(v), v).toBe(true);
  });

  it('covers a current position (end: null)', () => {
    expect(fixture.experience.some((e) => e.end === null)).toBe(true);
  });

  it('covers certifications with and without shortTitle', () => {
    expect(fixture.certifications.some((c) => 'shortTitle' in c)).toBe(true);
    expect(fixture.certifications.some((c) => !('shortTitle' in c))).toBe(true);
    expect(fixture.certifications.some((c) => c.status === 'inProgress')).toBe(true);
  });

  it('covers accented text', () => {
    expect(JSON.stringify(fixture)).toMatch(/[áéíóúñÑ]/);
  });

  it('covers a tie on end date (to test the start-date tie-break)', () => {
    const ends = fixture.experience.map((e) => e.end);
    expect(new Set(ends).size).toBeLessThan(ends.length);
  });

  it('uses only reserved example domains and fictitious phone numbers', () => {
    const urls = JSON.stringify(fixture).match(/https?:\/\/[^"\s]+/g) ?? [];
    for (const url of urls) expect(new URL(url).hostname).toMatch(/(^|\.)example\.(com|org)$/);
    expect(fixture.person.email.endsWith('@example.com')).toBe(true);
    expect(fixture.person.phone).toMatch(/555 01\d\d$/);
  });
});
