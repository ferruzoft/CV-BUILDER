/**
 * Rating graphics as inline SVG (never as text glyphs, so ATS parsers do not read stray
 * symbols). Each graphic carries an accessible label such as "4.5 of 5".
 */
import type { ResolvedRatingIcon } from '../rating/icon';
import { starParts } from '../rating/rating';
import type { ResolvedRating } from '../resolver/types';
import type { RatingStyle } from '../variants/schema';
import { esc } from './escape';

const STAR = 'M12 1.8l3.1 6.6 7.2.9-5.3 5 1.4 7.1L12 17.9l-6.4 3.5 1.4-7.1-5.3-5 7.2-.9z';

const OF: Record<string, string> = { en: 'of', es: 'de', pt: 'de' };

export function ratingAccessibleText(rating: ResolvedRating, locale: string): string {
  const value = Number.isInteger(rating.value)
    ? String(rating.value)
    : String(rating.value).replace('.', locale === 'en' ? '.' : ',');
  return `${value} ${OF[locale.split('-')[0] ?? ''] ?? 'of'} ${rating.max}`;
}

const UNITS: Record<string, Record<'stars' | 'dots' | 'bars', string>> = {
  en: { stars: 'stars', dots: 'dots', bars: '' },
  es: { stars: 'estrellas', dots: 'puntos', bars: '' },
  pt: { stars: 'estrelas', dots: 'pontos', bars: '' },
};

/** Alternative text for a rating picture: "4,5 de 5 estrellas", "3 of 5", "2,5 de 5 muelas". */
export function ratingAltText(
  rating: ResolvedRating,
  style: 'stars' | 'dots' | 'bars' | 'icon',
  locale: string,
  icon?: ResolvedRatingIcon,
): string {
  const unit =
    style === 'icon' ? (icon?.unit ?? '') : ((UNITS[locale.split('-')[0] ?? ''] ?? UNITS.en)?.[style] ?? '');
  return `${ratingAccessibleText(rating, locale)}${unit ? ` ${unit}` : ''}`;
}

/**
 * Hidden <svg> with what the graphics share: the gradient of a half unit and the shapes of the CV's icon, without a
 * colour of their own. Include it once per document.
 */
export function ratingDefs(icon?: ResolvedRatingIcon): string {
  // The path data passed the icon schema (only M/L/C/Z and numbers).
  const shapes = (icon?.shapes ?? []).map(
    (s) => `<path d="${esc(s.d)}"${s.evenOdd ? ' fill-rule="evenodd"' : ''}/>`,
  );
  return (
    '<svg class="cv-defs" width="0" height="0" aria-hidden="true" focusable="false">' +
    '<defs><linearGradient id="cv-half"><stop offset="50%" style="stop-color:var(--cv-star)"/>' +
    '<stop offset="50%" style="stop-color:var(--cv-star-empty)"/></linearGradient>' +
    `${icon ? `<g id="cv-icon">${shapes.join('')}</g>` : ''}</defs></svg>`
  );
}

function stars(rating: ResolvedRating): string {
  const parts = starParts(rating.value, rating.max);
  const size = 12;
  const gap = 2;
  const shapes: string[] = [];
  const fills = [
    ...Array<string>(parts.full).fill('var(--cv-star)'),
    ...Array<string>(parts.half).fill('url(#cv-half)'),
    ...Array<string>(parts.empty).fill('var(--cv-star-empty)'),
  ];
  fills.forEach((fill, i) => {
    shapes.push(`<path transform="translate(${i * (24 + gap * 2)} 0)" d="${STAR}" style="fill:${fill}"/>`);
  });
  const width = rating.max * (24 + gap * 2) - gap * 2;
  return `<svg class="cv-stars" viewBox="0 0 ${width} 24" height="${size}" width="${(size * width) / 24}" aria-hidden="true" focusable="false">${shapes.join('')}</svg>`;
}

function dots(rating: ResolvedRating): string {
  const parts = starParts(rating.value, rating.max);
  const circles: string[] = [];
  for (let i = 0; i < rating.max; i++) {
    const fill =
      i < parts.full
        ? 'var(--cv-star)'
        : i < parts.full + parts.half
          ? 'url(#cv-half)'
          : 'var(--cv-star-empty)';
    circles.push(`<circle cx="${i * 14 + 5}" cy="5" r="5" style="fill:${fill}"/>`);
  }
  const width = rating.max * 14 - 4;
  return `<svg class="cv-dots" viewBox="0 0 ${width} 10" height="8" width="${(8 * width) / 10}" aria-hidden="true" focusable="false">${circles.join('')}</svg>`;
}

/**
 * The user's icon (ADR 0024), one per unit, each in a nested <svg> viewport that clips it to its box. A half unit is
 * the icon in the empty colour with its left half drawn again in the full colour, clipped by a viewport half as wide.
 * Its shapes are in the document once (`ratingDefs`): a CV may have hundreds of units.
 */
function icons(rating: ResolvedRating, icon: ResolvedRatingIcon): string {
  const parts = starParts(rating.value, rating.max);
  const step = icon.width + 4;
  // Each unit is clipped to its own box, as in the Word picture: shapes reaching past the icon's viewBox
  // would otherwise paint over the gap and the next unit (found in review).
  const unit = (x: number, w: number, color: string) =>
    `<svg x="${String(x)}" y="0" width="${String(w)}" height="24" viewBox="0 0 ${String(w)} 24" overflow="hidden">` +
    `<use href="#cv-icon" style="fill:var(${color})"/></svg>`;
  const out: string[] = [];
  for (let i = 0; i < rating.max; i++) {
    const x = i * step;
    const full = i < parts.full;
    const half = !full && i < parts.full + parts.half;
    out.push(unit(x, icon.width, full ? '--cv-star' : '--cv-star-empty'));
    if (half) out.push(unit(x, icon.width / 2, '--cv-star'));
  }
  const width = rating.max * step - 4;
  return `<svg class="cv-icons" viewBox="0 0 ${String(width)} 24" height="12" width="${String(Math.round(((12 * width) / 24) * 100) / 100)}" aria-hidden="true" focusable="false">${out.join('')}</svg>`;
}

function bar(rating: ResolvedRating): string {
  const pct = Math.round((rating.value / rating.max) * 100);
  return (
    `<svg class="cv-bar" viewBox="0 0 100 6" width="60" height="5" preserveAspectRatio="none" aria-hidden="true" focusable="false">` +
    `<rect width="100" height="6" rx="3" style="fill:var(--cv-star-empty)"/>` +
    `<rect width="${pct}" height="6" rx="3" style="fill:var(--cv-star)"/></svg>`
  );
}

/**
 * Rating markup for a style; '' for `hidden`. The text style shows the level label. The icon style needs
 * the CV's icon (the resolver falls back to stars when there is none).
 */
export function ratingMarkup(
  rating: ResolvedRating | undefined,
  style: RatingStyle,
  locale: string,
  icon?: ResolvedRatingIcon,
): string {
  if (!rating || style === 'hidden') return '';
  if (style === 'text')
    return rating.levelLabel
      ? `<span class="cv-rating cv-rating--text">${esc(rating.levelLabel)}</span>`
      : '';
  const label = esc(ratingAccessibleText(rating, locale));
  const graphic =
    style === 'icon' && icon
      ? icons(rating, icon)
      : style === 'stars' || style === 'icon'
        ? stars(rating)
        : style === 'dots'
          ? dots(rating)
          : bar(rating);
  return `<span class="cv-rating cv-rating--${style}" role="img" aria-label="${label}">${graphic}</span>`;
}
