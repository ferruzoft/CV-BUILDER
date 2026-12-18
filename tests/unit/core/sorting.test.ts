import { describe, expect, it } from 'vitest';
import { field } from '@core/model/presets';
import type { SectionItem } from '@core/model/schema';
import { orderedItems } from '@core/sorting/entries';
import { fixtureDocument, section } from './helpers';

describe('orderedItems (auto: end desc, then start desc)', () => {
  it('orders the fixture experience: current first, then by end date, ties by start date', () => {
    const exp = section(fixtureDocument(), 'experience');
    expect(orderedItems(exp).map((i) => i.id)).toEqual([
      'northwind-current', // end: null (current)
      'contoso-retail', // 2024-02
      'fabrikam-freelance', // 2021-06
      'tailspin-long', // 2020-12, start 2019-02  ┐ tie on end date:
      'same-end-tie', // 2020-12, start 2018-06   ┘ later start first
      'adventure-short', // 2020-08 (listed BEFORE same-end-tie in the file)
    ]);
  });

  it('puts an overlapping later-ending job first even if it started earlier (overlapping jobs)', () => {
    const dateRange = field({ id: 'period', label: {}, type: 'dateRange' });
    const items: SectionItem[] = [
      { id: 'short-later-start', visible: true, values: { period: { start: '2022-03', end: '2022-05' } } },
      { id: 'long-earlier-start', visible: true, values: { period: { start: '2022-01', end: '2022-11' } } },
    ];
    expect(orderedItems({ sortMode: 'auto', fields: [dateRange], items }).map((i) => i.id)).toEqual([
      'long-earlier-start',
      'short-later-start',
    ]);
  });

  it('mixes year-only and year-month dates coherently', () => {
    const earlier = section(fixtureDocument(), 'earlier-experience');
    expect(orderedItems(earlier).map((i) => i.id)).toEqual(['proseware-intern', 'year-only-dates']);
  });

  it('two current entries are ordered by start date', () => {
    const dateRange = field({ id: 'period', label: {}, type: 'dateRange' });
    const items: SectionItem[] = [
      { id: 'older', visible: true, values: { period: { start: '2020-01', end: null } } },
      { id: 'newer', visible: true, values: { period: { start: '2023-01', end: null } } },
      { id: 'unknown-start', visible: true, values: { period: { start: null, end: null } } },
    ];
    expect(orderedItems({ sortMode: 'auto', fields: [dateRange], items }).map((i) => i.id)).toEqual([
      'newer',
      'older',
      'unknown-start',
    ]);
  });

  it('uses single date fields when there is no range, and keeps undated items last in file order', () => {
    const date = field({ id: 'date', label: {}, type: 'date' });
    const items: SectionItem[] = [
      { id: 'undated-a', visible: true, values: {} },
      { id: 'old', visible: true, values: { date: '2019' } },
      { id: 'undated-b', visible: true, values: {} },
      { id: 'new', visible: true, values: { date: '2025-05' } },
    ];
    expect(orderedItems({ sortMode: 'auto', fields: [date], items }).map((i) => i.id)).toEqual([
      'new',
      'old',
      'undated-a',
      'undated-b',
    ]);
  });

  it('manual mode keeps the stored order', () => {
    const certs = section(fixtureDocument(), 'certifications');
    expect(orderedItems(certs).map((i) => i.id)).toEqual(certs.items.map((i) => i.id));
  });

  it('never mutates the section', () => {
    const exp = section(fixtureDocument(), 'experience');
    const before = exp.items.map((i) => i.id);
    orderedItems(exp);
    expect(exp.items.map((i) => i.id)).toEqual(before);
  });
});
