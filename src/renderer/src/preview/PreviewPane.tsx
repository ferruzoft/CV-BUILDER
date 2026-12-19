import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Variant } from '@core/model/schema';
import { inLocale } from '@core/variants/schema';
import { draftFor, useOutputSettings } from '../store/output-settings';
import { useProjectStore } from '../store/project-store';
import { useActiveVariant } from '../store/variants';
import { loadPdf, renderPages } from './pdf';

export const PREVIEW_DEBOUNCE_MS = 500;

type Status = 'rendering' | 'ready' | 'error';

/**
 * Live, paginated preview: the main process prints the real PDF (same pipeline as the export),
 * so page breaks are exactly those of the exported file. Re-rendered after edits (debounced).
 */
export interface RenderedPreview {
  pdf: Uint8Array;
  pageCount: number;
}

export function PreviewPane({
  locale,
  variant: given,
  hideTitle = false,
  title,
  testId = 'preview',
  onRendered,
}: {
  locale: string;
  /** Defaults to the active variant. */
  variant?: Variant;
  hideTitle?: boolean;
  title?: string;
  testId?: string;
  /** Receives each rendered PDF (parser view, ATS checks, page estimate). */
  onRendered?: (result: RenderedPreview) => void;
}) {
  const { t } = useTranslation();
  const doc = useProjectStore((s) => s.document);
  const active = useActiveVariant();
  const base = given ?? active;
  const variant = useMemo(() => (base ? inLocale(base, locale) : null), [base, locale]);
  const themePatch = useOutputSettings((s) => (variant ? draftFor(s.draft, variant.themeId) : undefined));
  // Latest callback, updated after render so the render effect does not re-run when it changes.
  const rendered = useRef(onRendered);
  useEffect(() => {
    rendered.current = onRendered;
  }, [onRendered]);
  const container = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<Status>('rendering');
  const [pageCount, setPageCount] = useState(0);
  const [missing, setMissing] = useState(0);
  const [error, setError] = useState('');
  const request = useRef(0);

  useEffect(() => {
    if (!doc || !variant) return;
    const id = ++request.current;
    const timer = setTimeout(() => {
      setStatus('rendering');
      void (async () => {
        try {
          const result = await window.cvApi.renderPreview(doc, variant, themePatch);
          if (id !== request.current) return;
          rendered.current?.({ pdf: result.pdf.slice(), pageCount: result.pageCount });
          const { pdf, destroy } = await loadPdf(result.pdf);
          const width = Math.max(200, (container.current?.clientWidth ?? 360) - 2);
          const canvases = await renderPages(pdf, width).finally(() => destroy());
          if (id !== request.current || !container.current) return;
          container.current.replaceChildren(...canvases);
          setPageCount(result.pageCount);
          setMissing(result.missingTranslations);
          setStatus('ready');
        } catch (e) {
          if (id !== request.current) return;
          setError(e instanceof Error ? e.message : String(e));
          setStatus('error');
        }
      })();
    }, PREVIEW_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [doc, variant, themePatch]);

  return (
    <section className="preview" aria-labelledby={`${testId}-title`} data-testid={testId}>
      <div className="preview__header">
        <h2 id={`${testId}-title`} className={hideTitle ? 'visually-hidden' : undefined}>
          {title ?? t('preview.title')}
        </h2>
        <span
          className="preview__status"
          role="status"
          aria-live="polite"
          data-testid={`${testId}-status`}
          data-status={status}
        >
          {status === 'rendering'
            ? t('preview.rendering')
            : status === 'error'
              ? t('preview.error')
              : t('preview.pages', { count: pageCount })}
        </span>
      </div>
      {status === 'ready' && missing > 0 && (
        <p className="badge badge--warning preview__missing">
          {t('preview.missing', { count: missing, locale })}
        </p>
      )}
      {status === 'error' && <p className="field-error">{error}</p>}
      <div
        ref={container}
        className={`preview__pages${status === 'rendering' ? ' preview__pages--busy' : ''}`}
        data-testid={`${testId}-pages`}
        data-page-count={pageCount}
      />
    </section>
  );
}
