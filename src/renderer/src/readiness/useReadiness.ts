import { useEffect, useMemo } from 'react';
import { themeResolveOptions } from '@core/export/formats';
import { computeReadiness, type Readiness } from '@core/readiness/score';
import { resolveCv } from '@core/resolver/resolve';
import { inLocale } from '@core/variants/schema';
import { useOutputSettings } from '../store/output-settings';
import { useProjectStore } from '../store/project-store';
import { useActiveVariant } from '../store/variants';
import { pageCountKey, usePageCounts } from './page-counts';

/** Waits this long after the last change before printing a CV only to count its pages (Home). */
const PRINT_DELAY_MS = 800;

export interface ReadinessNow {
  readiness: Readiness;
  /** The length was measured on this very document (not on an earlier version of it). */
  fresh: boolean;
}

/**
 * The readiness of the active variant in `locale` (ADR 0029), with the saved theme — the theme editor's unsaved
 * changes are not the CV yet. `printIfStale`: where no preview is shown (Home), print the CV to learn its length
 * when no count matches the current document; elsewhere the docked preview reports it.
 */
export function useReadiness(locale: string, printIfStale = false): ReadinessNow | null {
  const doc = useProjectStore((s) => s.document);
  const active = useActiveVariant();
  const themes = useOutputSettings((s) => s.themes);
  const shownLocale = doc?.locales.available.includes(locale) ? locale : (doc?.locales.default ?? locale);
  const variant = useMemo(() => (active ? inLocale(active, shownLocale) : null), [active, shownLocale]);
  const manifest = themes.find((th) => th.id === variant?.themeId)?.manifest ?? null;
  const key = variant ? pageCountKey(variant) : '';
  const count = usePageCounts((s) => s.counts[key]);
  const fresh = count?.doc === doc;

  useEffect(() => {
    if (!printIfStale || !doc || !variant || fresh) return;
    let alive = true;
    const timer = setTimeout(() => {
      void window.cvApi
        .renderPreview(doc, variant, undefined)
        .then((result) => {
          if (alive) usePageCounts.getState().remember(variant, result.pageCount, doc);
        })
        .catch(() => undefined); // the length stays as it was ("not checked yet" if never known)
    }, PRINT_DELAY_MS);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [printIfStale, doc, variant, fresh]);

  const pages = count?.pages;
  const readiness = useMemo(() => {
    if (!doc || !variant || !manifest) return null;
    const cv = resolveCv(doc, variant, themeResolveOptions({ manifest, css: '', source: 'builtin' }));
    return computeReadiness({
      doc,
      variant,
      cv,
      theme: manifest,
      ...(pages !== undefined ? { pageCount: pages } : {}),
    });
  }, [doc, variant, manifest, pages]);
  return readiness ? { readiness, fresh } : null;
}
