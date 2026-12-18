import { describe, expect, it } from 'vitest';
import {
  dateSortKey,
  formatDateRange,
  formatPartialDate,
  isPartialDate,
  monthShortName,
  parsePartialDate,
  rangeFromDraft,
} from '@core/dates/partial-date';

describe('partial dates', () => {
  it.each(['2014', '2025-06', '1999-12', '2000-01'])('accepts %s', (v) => {
    expect(isPartialDate(v)).toBe(true);
  });

  it.each(['14', '2025-6', '2025-13', '2025-00', '2025/06', '2025-06-01', 'June 2025', ''])(
    'rejects %s',
    (v) => {
      expect(isPartialDate(v)).toBe(false);
    },
  );

  it('parses both precisions', () => {
    expect(parsePartialDate('2014')).toEqual({ year: 2014, month: null });
    expect(parsePartialDate('2025-06')).toEqual({ year: 2025, month: 6 });
    expect(parsePartialDate('nope')).toBeNull();
  });

  it('year-only dates sort at the start or end of the year depending on usage', () => {
    expect(dateSortKey('2018', 'end')).toBeGreaterThan(dateSortKey('2018-11', 'end'));
    expect(dateSortKey('2018', 'start')).toBeLessThan(dateSortKey('2018-02', 'start'));
  });
});

describe('formatting per locale', () => {
  it('formats yyyy-mm consistently per language', () => {
    expect(formatPartialDate('2025-06', 'en')).toBe('Jun 2025');
    expect(formatPartialDate('2025-06', 'es')).toBe('jun 2025');
    expect(formatPartialDate('2025-06', 'pt')).toBe('jun 2025');
    expect(formatPartialDate('2027-02', 'pt')).toBe('fev 2027');
    expect(formatPartialDate('2026-09', 'es')).toBe('sep 2026');
    expect(formatPartialDate('2026-09', 'pt')).toBe('set 2026');
  });

  it('keeps year-only dates as the year', () => {
    for (const l of ['en', 'es', 'pt']) expect(formatPartialDate('2014', l)).toBe('2014');
  });

  it('formats ranges, including current positions', () => {
    expect(formatDateRange({ start: '2025-06', end: '2026-11' }, 'en')).toBe('Jun 2025 – Nov 2026');
    expect(formatDateRange({ start: '2014', end: '2018' }, 'es')).toBe('2014 – 2018');
    expect(formatDateRange({ start: '2024-03', end: null }, 'en')).toBe('Mar 2024 – Present');
    expect(formatDateRange({ start: '2024-03', end: null }, 'es')).toBe('mar 2024 – actualidad');
    expect(formatDateRange({ start: '2024-03', end: null }, 'pt')).toBe('mar 2024 – atual');
    expect(formatDateRange({ start: null, end: '2020' }, 'en')).toBe('2020');
  });

  it('accepts overrides for the "present" label', () => {
    expect(formatDateRange({ start: '2024', end: null }, 'en', { presentLabels: { en: 'Now' } })).toBe(
      '2024 – Now',
    );
  });

  it('falls back to Intl for other locales and regional variants', () => {
    expect(monthShortName(6, 'pt-BR')).toBe('jun');
    expect(formatPartialDate('2025-06', 'fr')).toMatch(/^juin 2025$/);
  });
});

describe('rangeFromDraft (date-range editor)', () => {
  it('current → end null, keeping the start', () => {
    expect(rangeFromDraft({ start: '2026-01', end: null, current: true })).toEqual({
      start: '2026-01',
      end: null,
    });
    expect(rangeFromDraft({ start: null, end: null, current: true })).toEqual({ start: null, end: null });
  });

  it('closed ranges and end-only ranges', () => {
    expect(rangeFromDraft({ start: '2014', end: '2018', current: false })).toEqual({
      start: '2014',
      end: '2018',
    });
    expect(rangeFromDraft({ start: null, end: '2020', current: false })).toEqual({
      start: null,
      end: '2020',
    });
  });

  it('empty → not set; start only → incomplete (never silently "current")', () => {
    expect(rangeFromDraft({ start: null, end: null, current: false })).toBeUndefined();
    expect(rangeFromDraft({ start: '2026-01', end: null, current: false })).toBe('incomplete');
  });
});
