import type { ScreenId } from '../store/navigation';

/**
 * The guided tour (ADR 0019). A step without `target` is a centered card; otherwise the element matching the
 * CSS selector is highlighted on `screen`. Texts: `tour.steps.<id>.title` / `.body` in every UI language.
 */
export interface TourStep {
  id: string;
  screen?: ScreenId;
  target?: string;
}

export const TOUR_STEPS: readonly TourStep[] = [
  { id: 'welcome' },
  { id: 'navigation', screen: 'editor', target: '.app-nav__list' },
  { id: 'contentLanguage', screen: 'editor', target: '.locale-bar' },
  { id: 'sections', screen: 'editor', target: '.section-tree' },
  { id: 'preview', screen: 'editor', target: '.editor__aside' },
  { id: 'variants', screen: 'variants', target: '.variants__list' },
  { id: 'themes', screen: 'themes', target: '.themes__list' },
  { id: 'export', screen: 'export', target: '.export__form' },
  { id: 'ats', screen: 'export', target: '.export__preview' },
  { id: 'saving', screen: 'export', target: '.app-nav__footer' },
  { id: 'home', screen: 'home', target: '[data-testid="nav-home"]' },
];
