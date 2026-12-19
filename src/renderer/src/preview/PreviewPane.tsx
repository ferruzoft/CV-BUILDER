import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { defaultVariant } from '@core/variants/schema';
import { selectThemePatch, useOutputSettings } from '../store/output-settings';
import { useProjectStore } from '../store/project-store';
import { loadPdf, renderPages } from './pdf';

export const PREVIEW_DEBOUNCE_MS = 500;

type Status = 'rendering' | 'ready' | 'error';

/**
 * Live, paginated preview: the main process prints the real PDF (same pipeline as the export),
 * so page breaks are exactly those of the exported file. Re-rendered after edits (debounced).
 */
export function PreviewPane({ locale, hideTitle = false }: { locale: string; hideTitle?: boolean }) {
  const { t } = useTranslation();
  const doc = useProjectStore((s) => s.document);
  const themeId = useOutputSettings((s) => s.themeId);
  const pageSize = useOutputSettings((s) => s.pageSize);
  const themePatch = useOutputSettings(selectThemePatch);
  const container = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<Status>('rendering');
  const [pageCount, setPageCount] = useState(0);
  const [missing, setMissing] = useState(0);
  const [error, setError] = useState('');
  const request = useRef(0);

  useEffect(() => {
    if (!doc) return;
    const id = ++request.current;
    const timer = setTimeout(() => {
      setStatus('rendering');
      void (async () => {
        try {
          const result = await window.cvApi.renderPreview(
            doc,
            defaultVariant(locale, themeId, pageSize),
            themePatch,
          );
          if (id !== request.current) return;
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
  }, [doc, locale, themeId, pageSize, themePatch]);

  return (
    <section className="preview" aria-labelledby="preview-title" data-testid="preview">
      <div className="preview__header">
        <h2 id="preview-title" className={hideTitle ? 'visually-hidden' : undefined}>
          {t('preview.title')}
        </h2>
        <span
          className="preview__status"
          role="status"
          aria-live="polite"
          data-testid="preview-status"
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
        data-testid="preview-pages"
        data-page-count={pageCount}
      />
    </section>
  );
}
