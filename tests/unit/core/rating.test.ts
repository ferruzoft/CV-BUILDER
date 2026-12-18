import { describe, expect, it } from 'vitest';
import { normalizeRating, ratingFraction, ratingLevel, starParts } from '@core/rating/rating';

describe('starParts (half stars)', () => {
  it.each([
    [5, { full: 5, half: 0, empty: 0 }],
    [4, { full: 4, half: 0, empty: 1 }],
    [4.5, { full: 4, half: 1, empty: 0 }],
    [2.5, { full: 2, half: 1, empty: 2 }],
    [0.5, { full: 0, half: 1, empty: 4 }],
    [0, { full: 0, half: 0, empty: 5 }],
  ])('%s → %o', (rating, parts) => {
    expect(starParts(rating)).toEqual(parts);
  });

  it('always adds up to max', () => {
    for (let r = 0; r <= 5; r += 0.5) {
      const p = starParts(r);
      expect(p.full + p.half + p.empty).toBe(5);
    }
  });

  it('supports other scales', () => {
    expect(starParts(7.5, 10)).toEqual({ full: 7, half: 1, empty: 2 });
  });
});

describe('normalizeRating', () => {
  it('clamps and rounds to half steps', () => {
    expect(normalizeRating(7)).toBe(5);
    expect(normalizeRating(-1)).toBe(0);
    expect(normalizeRating(2.3)).toBe(2.5);
    expect(normalizeRating(2.2)).toBe(2);
    expect(normalizeRating(Number.NaN)).toBe(0);
  });
});

describe('ratingLevel (text style, default thresholds)', () => {
  it('reproduces theme C: 5 = Expert, 4 = Advanced, 3 and 2.5 = Working knowledge', () => {
    expect(ratingLevel(5)?.label.en).toBe('Expert');
    expect(ratingLevel(4)?.label.en).toBe('Advanced');
    expect(ratingLevel(3)?.label.en).toBe('Working knowledge');
    expect(ratingLevel(2.5)?.label.en).toBe('Working knowledge');
  });

  it('uses inclusive thresholds 4.75 and 3.75', () => {
    expect(ratingLevel(4.5)?.id).toBe('advanced');
    expect(ratingLevel(3.5)?.id).toBe('working');
    expect(ratingLevel(4.75)?.id).toBe('expert');
  });

  it('accepts custom levels in any order', () => {
    const levels = [
      { id: 'low', min: 0, label: { en: 'Low' } },
      { id: 'high', min: 3, label: { en: 'High' } },
    ];
    expect(ratingLevel(3, levels)?.id).toBe('high');
    expect(ratingLevel(2.5, levels)?.id).toBe('low');
  });

  it('scales ratings from other maxima to the 0..5 thresholds', () => {
    expect(ratingLevel(10, undefined, 10)?.id).toBe('expert');
    expect(ratingLevel(8, undefined, 10)?.id).toBe('advanced');
  });
});

describe('ratingFraction', () => {
  it('formats for accessible text', () => {
    expect(ratingFraction(4)).toBe('4/5');
    expect(ratingFraction(2.5)).toBe('2.5/5');
  });
});
