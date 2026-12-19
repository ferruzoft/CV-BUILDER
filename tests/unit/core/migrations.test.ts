import { describe, expect, it } from 'vitest';
import { migrateToCurrent } from '@core/migrations';
import { CURRENT_SCHEMA_VERSION } from '@core/model/schema';
import { createEmptyDocument } from '@core/project/empty';
import { fixtureDocument, rawFixture, section } from './helpers';

describe('migrateToCurrent: seed v1 → v2', () => {
  it('migrates the fixture and reports the source version', () => {
    const result = migrateToCurrent(rawFixture());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.fromVersion).toBe(1);
    expect(result.migrated).toBe(true);
    expect(result.document.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
  });

  it('creates the standard sections in reference order', () => {
    const doc = fixtureDocument();
    expect(doc.sections.map((s) => s.id)).toEqual([
      'summary',
      'skills',
      'languages',
      'experience',
      'earlier-experience',
      'education',
      'certifications',
      'achievements',
    ]);
  });

  it('keeps every item (nothing lost, nothing invented)', () => {
    const raw = rawFixture() as Record<string, unknown[]>;
    const doc = fixtureDocument();
    expect(section(doc, 'skills').items).toHaveLength(raw.skills?.length ?? -1);
    expect(section(doc, 'languages').items).toHaveLength(raw.languages?.length ?? -1);
    expect(section(doc, 'experience').items).toHaveLength(raw.experience?.length ?? -1);
    expect(section(doc, 'earlier-experience').items).toHaveLength(raw.earlierExperience?.length ?? -1);
    expect(section(doc, 'education').items).toHaveLength(raw.education?.length ?? -1);
    expect(section(doc, 'certifications').items).toHaveLength(raw.certifications?.length ?? -1);
    expect(section(doc, 'achievements').items).toHaveLength(raw.achievements?.length ?? -1);
  });

  it('maps profile, summary and metadata', () => {
    const doc = fixtureDocument();
    expect(doc.profile.name).toBe('Ana Lucía Ejemplo Núñez');
    expect(doc.profile.headline.es).toBe('Senior QA Engineer · Automatización de pruebas (QA)');
    expect(doc.profile.links.map((l) => l.id)).toEqual(['linkedin', 'github']);
    expect(section(doc, 'summary').items[0]?.values.text).toMatchObject({
      en: expect.stringContaining('QA engineer'),
    });
    expect(doc.metadata.keywords.en).toContain('Cypress');
    expect(doc.metadata.customProperties.map((p) => p.key)).toEqual(['LinkedIn', 'GitHub', 'Location']);
    expect(doc.metadata.customProperties[2]?.value).toEqual({
      en: 'Cusco, Peru',
      es: 'Cusco, Perú',
      pt: 'Cusco, Peru',
    });
  });

  it('keeps half-star ratings, hidden items and the skills footnote', () => {
    const skills = section(fixtureDocument(), 'skills');
    expect(skills.items.find((i) => i.id === 'regression-strategy')?.values.rating).toBe(4.5);
    expect(skills.items.find((i) => i.id === 'hidden-skill')?.visible).toBe(false);
    expect(skills.footnote?.es).toMatch(/^También:/);
  });

  it('turns start/end into a dateRange and keeps end:null as current', () => {
    const exp = section(fixtureDocument(), 'experience');
    expect(exp.items.find((i) => i.id === 'northwind-current')?.values.period).toEqual({
      start: '2024-03',
      end: null,
    });
    const edu = section(fixtureDocument(), 'education');
    expect(edu.items[0]?.values.period).toEqual({ start: '2013', end: '2018' });
  });

  it('maps certifications: shortTitle optional, date vs period, status ids', () => {
    const certs = section(fixtureDocument(), 'certifications');
    const inProgress = certs.items.find((i) => i.id === 'data-quality-program');
    expect(inProgress?.values.status).toBe('in-progress');
    expect(inProgress?.values.period).toEqual({ start: '2026-10', end: '2027-03' });
    expect(inProgress?.values['short-title']).toBeDefined();
    const noShort = certs.items.find((i) => i.id === 'no-short-title');
    expect(noShort?.values['short-title']).toBeUndefined();
    expect(noShort?.values.date).toBe('2022');
    expect(certs.sortMode).toBe('manual');
  });

  it('is idempotent: a v2 document passes through unchanged', () => {
    const doc = fixtureDocument();
    const again = migrateToCurrent(structuredClone(doc));
    expect(again.ok && again.migrated).toBe(false);
    expect(again.ok && again.document).toEqual(doc);
  });

  it('accepts an empty document', () => {
    const result = migrateToCurrent(createEmptyDocument());
    expect(result.ok).toBe(true);
  });
});

describe('migrateToCurrent: v2 → v3 (variants)', () => {
  it('gives a v2 project one "General" variant in its default language', () => {
    const { variants: _drop, ...v2 } = { ...fixtureDocument(), schemaVersion: 2 };
    expect(_drop).toHaveLength(1);
    const result = migrateToCurrent(v2);
    if (!result.ok) throw new Error(result.message);
    expect(result).toMatchObject({ fromVersion: 2, migrated: true });
    expect(result.document.variants).toEqual([
      { id: 'general', name: 'General', locale: 'en', themeId: 'minimal-ats', pageSize: 'A4' },
    ]);
    expect(result.document.sections).toEqual(fixtureDocument().sections);
  });

  it('rejects duplicate variant ids and a document without variants', () => {
    const doc = fixtureDocument();
    const dup = { ...doc, variants: [...doc.variants, ...doc.variants] };
    expect(migrateToCurrent(dup)).toMatchObject({ ok: false, error: 'invalid' });
    expect(migrateToCurrent({ ...doc, variants: [] })).toMatchObject({ ok: false, error: 'invalid' });
  });
});

describe('migrateToCurrent: errors', () => {
  it('rejects non-objects', () => {
    expect(migrateToCurrent([])).toMatchObject({ ok: false, error: 'notAnObject' });
    expect(migrateToCurrent('x')).toMatchObject({ ok: false, error: 'notAnObject' });
  });

  it('rejects missing or newer versions', () => {
    expect(migrateToCurrent({})).toMatchObject({ ok: false, error: 'unknownVersion' });
    expect(migrateToCurrent({ schemaVersion: 99 })).toMatchObject({ ok: false, error: 'newerVersion' });
  });

  it('explains what is wrong in an invalid seed', () => {
    const raw = rawFixture();
    (raw.experience as { start: string }[])[0]!.start = 'June 2025';
    const result = migrateToCurrent(raw);
    expect(result).toMatchObject({ ok: false, error: 'invalid' });
    expect(!result.ok && result.message).toContain('experience');
  });

  it('rejects a v2 document with structural problems', () => {
    const doc = fixtureDocument() as unknown as { sections: { id: string }[] };
    doc.sections[1]!.id = 'summary'; // duplicate id
    const result = migrateToCurrent(doc);
    expect(result).toMatchObject({ ok: false, error: 'invalid' });
    expect(!result.ok && result.issues?.some((i) => i.message.includes('Duplicate section id'))).toBe(true);
  });
});
