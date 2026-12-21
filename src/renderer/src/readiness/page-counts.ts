import { create } from 'zustand';
import type { CvDocument, Variant } from '@core/model/schema';

/**
 * Pages of the last preview printed for each variant × language × theme × page size (ADR 0029). Every docked
 * preview publishes here, so the readiness score knows the length without printing the CV again; Home, which
 * has no preview, prints when nothing current is known.
 *
 * Each count remembers the document it was printed from (variants live in the document too): a count from an
 * older document still shows, but is not *fresh* — a milestone is never celebrated on it.
 */
export interface PageCount {
  pages: number;
  doc: CvDocument;
}

interface PageCountState {
  counts: Record<string, PageCount>;
  remember: (variant: Variant, pages: number, doc: CvDocument) => void;
}

export function pageCountKey(variant: Variant): string {
  return [variant.id, variant.locale, variant.themeId, variant.pageSize].join('|');
}

export const usePageCounts = create<PageCountState>()((set) => ({
  counts: {},
  remember: (variant, pages, doc) => {
    set((s) => ({ counts: { ...s.counts, [pageCountKey(variant)]: { pages, doc } } }));
  },
}));
