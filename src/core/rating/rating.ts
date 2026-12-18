/**
 * Ratings: 0..max (default 5) in steps of 0.5 (half stars).
 */
import type { LocalizedText } from '../i18n/locales';

export const RATING_STEP = 0.5;
export const DEFAULT_RATING_MAX = 5;

export interface StarParts {
  full: number;
  half: number;
  empty: number;
}

/** Clamps to [0, max] and rounds to the nearest half step. */
export function normalizeRating(value: number, max = DEFAULT_RATING_MAX): number {
  if (!Number.isFinite(value)) return 0;
  const clamped = Math.min(Math.max(value, 0), max);
  return Math.round(clamped / RATING_STEP) * RATING_STEP;
}

/** 2.5 of 5 → { full: 2, half: 1, empty: 2 }. */
export function starParts(rating: number, max = DEFAULT_RATING_MAX): StarParts {
  const r = normalizeRating(rating, max);
  const full = Math.floor(r);
  const half = r - full >= RATING_STEP ? 1 : 0;
  return { full, half, empty: max - full - half };
}

/** A text level for the "text" rating style (e.g. Expert ≥ 4.75). */
export interface RatingLevel {
  id: string;
  /** Inclusive lower bound on the 0..5 scale. */
  min: number;
  label: LocalizedText;
}

/**
 * Default thresholds. With the reference data: 5 → Expert, 4 → Advanced,
 * 3 and 2.5 → Working knowledge (theme C).
 */
export const DEFAULT_RATING_LEVELS: readonly RatingLevel[] = [
  { id: 'expert', min: 4.75, label: { en: 'Expert', es: 'Experto', pt: 'Especialista' } },
  { id: 'advanced', min: 3.75, label: { en: 'Advanced', es: 'Avanzado', pt: 'Avançado' } },
  {
    id: 'working',
    min: 0,
    label: { en: 'Working knowledge', es: 'Conocimiento práctico', pt: 'Conhecimento prático' },
  },
];

/**
 * Picks the level with the highest `min` that is ≤ rating. Ratings on a scale other
 * than 5 are first converted to the 0..5 scale the thresholds are expressed in.
 */
export function ratingLevel(
  rating: number,
  levels: readonly RatingLevel[] = DEFAULT_RATING_LEVELS,
  max = DEFAULT_RATING_MAX,
): RatingLevel | undefined {
  const onFive = (normalizeRating(rating, max) / max) * DEFAULT_RATING_MAX;
  return [...levels].sort((a, b) => b.min - a.min).find((level) => onFive >= level.min);
}

/** Accessible text such as "4.5 of 5". The renderer localizes "of". */
export function ratingFraction(rating: number, max = DEFAULT_RATING_MAX): string {
  const r = normalizeRating(rating, max);
  return `${Number.isInteger(r) ? r.toFixed(0) : r.toFixed(1)}/${max}`;
}
