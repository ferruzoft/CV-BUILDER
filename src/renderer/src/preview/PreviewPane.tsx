import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { CvDocument, Variant } from '@core/model/schema';
import type { ThemePatch } from '@core/themes/manifest';
import { inLocale } from '@core/variants/schema';
import type { PreviewApi } from '@shared/api';
import { draftFor, useOutputSettings } from '../store/output-settings';
import { useProjectStore } from '../store/project-store';
import { useActiveVariant } from '../store/variants';
import { usePageCounts } from '../readiness/page-counts';
import { followSource, usePreviewWindow, type PreviewSource } from './preview-window';
import {
  drawLens,
  LENS_HEIGHT,
  LENS_SCALE,
  LENS_WIDTH,
  lensOrigin,
  loadLensEnabled,
  saveLensEnabled,
  type LensPosition,
} from './magnifier';
import { loadPdf, renderPages } from './pdf';

export const PREVIEW_DEBOUNCE_MS = 500;

/** Zoom relative to "fit the pane width" (100 %). Remembered on this machine for every docked preview. */
const ZOOM_KEY = 'cv-builder.previewZoom';
const ZOOM_MIN = 0.5;
const ZOOM_MAX = 3;
const ZOOM_STEP = 0.25;

function clampZoom(z: number): number {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(z * 100) / 100));
}

function loadZoom(key: string): number {
  const z = Number(window.localStorage.getItem(key));
  return Number.isFinite(z) && z > 0 ? clampZoom(z) : 1;
}

function saveZoom(key: string, z: number): void {
  window.localStorage.setItem(key, String(z));
}

type Status = 'rendering' | 'ready' | 'error';

/**
 * Live, paginated preview: the main process prints the real PDF (same pipeline as the export),
 * so page breaks are exactly those of the exported file. Re-rendered after edits (debounced).
 */
export interface RenderedPreview {
  pdf: Uint8Array;
  pageCount: number;
}

export type RenderPreview = PreviewApi['renderPreview'];

/**
 * The paginated preview of one document × variant: asks main for the PDF (debounced), draws it with pdf.js at
 * the pane's width × zoom, with the magnifier. Used docked (PreviewPane) and, without zoom and magnifier
 * (`tools={false}`, at the user's request), in the preview window.
 */
export function PreviewView({
  doc,
  variant,
  themePatch,
  render,
  hideTitle = false,
  title,
  testId = 'preview',
  tools = true,
  actions,
  onRendered,
}: {
  doc: CvDocument | null;
  /** Already in the language to show. */
  variant: Variant | null;
  themePatch: ThemePatch | undefined;
  render: RenderPreview;
  hideTitle?: boolean;
  title?: string;
  testId?: string;
  /** Zoom buttons and the magnifier; without them the pages always fit the width. */
  tools?: boolean;
  /** More buttons for the toolbar (e.g. "Open in window"). */
  actions?: ReactNode;
  /** Receives each rendered PDF (parser view, ATS checks, page estimate). */
  onRendered?: (result: RenderedPreview) => void;
}) {
  const { t } = useTranslation();
  const locale = variant?.locale ?? '';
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
  /** The last PDF from main; drawing it again (resize, zoom) needs no new print. */
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  /** What the drawn pages show ("theme|pageSize|locale"), for tests waiting on a specific render. */
  const [pdfFor, setPdfFor] = useState('');
  const [drawnFor, setDrawnFor] = useState('');
  /** Width of the pages area; 0 while the pane is hidden (e.g. another tab is open). */
  const [width, setWidth] = useState(0);
  const [zoom, setZoom] = useState(() => (tools ? loadZoom(ZOOM_KEY) : 1));
  const request = useRef(0);

  // 1. Ask main for the PDF after edits (debounced).
  useEffect(() => {
    if (!doc || !variant) return;
    const id = ++request.current;
    const timer = setTimeout(() => {
      setStatus('rendering');
      void (async () => {
        try {
          const result = await render(doc, variant, themePatch);
          if (id !== request.current) return;
          rendered.current?.({ pdf: result.pdf.slice(), pageCount: result.pageCount });
          // Without the theme editor's unsaved changes, the length is the variant's own (readiness score).
          if (themePatch === undefined) usePageCounts.getState().remember(variant, result.pageCount, doc);
          setPageCount(result.pageCount);
          setMissing(result.missingTranslations);
          setPdfBytes(result.pdf);
          setPdfFor(`${variant.themeId}|${variant.pageSize}|${variant.locale}`);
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
  }, [doc, variant, themePatch, render]);

  // 2. Follow the real width of the pane (it is 0 while hidden, so drawing waits until it is shown).
  useEffect(() => {
    const el = container.current;
    if (!el) return;
    let frame = 0;
    const observer = new ResizeObserver((entries) => {
      const next = Math.floor(entries[0]?.contentRect.width ?? 0);
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (next > 0) setWidth((w) => (Math.abs(w - next) >= 8 ? next : w));
      });
    });
    observer.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);

  // 3. Draw the pages at the pane's width × zoom.
  useEffect(() => {
    if (!pdfBytes || width === 0) return;
    let alive = true;
    // Read through a function: the cleanup below flips the flag while the drawing is awaited.
    const current = () => alive;
    void (async () => {
      try {
        const { pdf, destroy } = await loadPdf(pdfBytes.slice());
        const canvases = await renderPages(pdf, Math.max(160, Math.floor((width - 2) * zoom))).finally(() =>
          destroy(),
        );
        if (!current() || !container.current) return;
        container.current.replaceChildren(...canvases);
        // A new drawing: the magnifier's sharp copy is made again on the next hover.
        drawn.current = { bytes: pdfBytes, cssWidth: Math.max(160, Math.floor((width - 2) * zoom)) };
        setDrawnFor(`${pdfFor}|${String(zoom)}`);
        sharp.current = null;
        setStatus('ready');
      } catch (e) {
        if (!current()) return;
        setError(e instanceof Error ? e.message : String(e));
        setStatus('error');
      }
    })();
    return () => {
      alive = false;
    };
  }, [pdfBytes, pdfFor, width, zoom]);

  const changeZoom = (next: number) => {
    const z = clampZoom(next);
    setZoom(z);
    saveZoom(ZOOM_KEY, z);
  };

  // ------------------------------------------------------------ magnifier
  const [lensOn, setLensOn] = useState(() => tools && loadLensEnabled());
  const drawn = useRef<{ bytes: Uint8Array; cssWidth: number } | null>(null);
  const sharp = useRef<Promise<HTMLCanvasElement[]> | null>(null);
  const lensBox = useRef<HTMLDivElement>(null);
  const lensCanvas = useRef<HTMLCanvasElement>(null);
  const pointer = useRef<{ page: number; at: LensPosition } | null>(null);

  const sharpPages = (): Promise<HTMLCanvasElement[]> | null => {
    const source = drawn.current;
    if (!source) return null;
    sharp.current ??= (async () => {
      const { pdf, destroy } = await loadPdf(source.bytes.slice());
      return renderPages(pdf, source.cssWidth * LENS_SCALE).finally(() => destroy());
    })();
    return sharp.current;
  };

  const hideLens = () => {
    pointer.current = null;
    if (lensBox.current) lensBox.current.hidden = true;
  };

  const showLens = () => {
    const target = pointer.current;
    const box = lensBox.current;
    const canvas = lensCanvas.current;
    const pages = sharpPages();
    if (!target || !box || !canvas || !pages) return;
    void pages.then((list) => {
      // The pointer may have moved on (or left) while the sharp copy was being drawn.
      const now = pointer.current;
      const source = now ? list[now.page] : undefined;
      if (!now || !source) return;
      drawLens(canvas, source, now.at);
      const { left, top } = lensOrigin(now.at);
      box.style.left = `${String(left)}px`;
      box.style.top = `${String(top)}px`;
      box.hidden = false;
    });
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!lensOn || e.pointerType === 'touch' || status !== 'ready') return;
    const page = (e.target as HTMLElement).closest<HTMLCanvasElement>('canvas.preview__page');
    if (!page) {
      hideLens();
      return;
    }
    const rect = page.getBoundingClientRect();
    pointer.current = {
      page: Number(page.dataset.page ?? '1') - 1,
      at: {
        clientX: e.clientX,
        clientY: e.clientY,
        rx: (e.clientX - rect.left) / rect.width,
        ry: (e.clientY - rect.top) / rect.height,
      },
    };
    showLens();
  };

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
        <span className="preview__zoom" role="group" aria-label={t('preview.zoom')}>
          {tools && (
            <>
              <button
                type="button"
                className="button button--small button--icon"
                data-testid={`${testId}-zoom-out`}
                aria-label={t('preview.zoomOut')}
                disabled={zoom <= ZOOM_MIN}
                onClick={() => {
                  changeZoom(zoom - ZOOM_STEP);
                }}
              >
                −
              </button>
              <button
                type="button"
                className="button button--small preview__zoom-value"
                data-testid={`${testId}-zoom-reset`}
                aria-label={t('preview.zoomReset')}
                title={t('preview.zoomReset')}
                onClick={() => {
                  changeZoom(1);
                }}
              >
                {Math.round(zoom * 100)} %
              </button>
              <button
                type="button"
                className="button button--small button--icon"
                data-testid={`${testId}-zoom-in`}
                aria-label={t('preview.zoomIn')}
                disabled={zoom >= ZOOM_MAX}
                onClick={() => {
                  changeZoom(zoom + ZOOM_STEP);
                }}
              >
                +
              </button>
              <button
                type="button"
                className="button button--small preview__lens-toggle"
                data-testid={`${testId}-lens`}
                aria-pressed={lensOn}
                title={t('preview.lensHint')}
                onClick={() => {
                  const next = !lensOn;
                  setLensOn(next);
                  saveLensEnabled(next);
                  if (!next) hideLens();
                }}
              >
                {t('preview.lens')}
              </button>
            </>
          )}
          {actions}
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
        data-zoom={zoom}
        data-rendered={drawnFor}
        data-lens={lensOn ? 'on' : 'off'}
        onPointerMove={onPointerMove}
        onPointerLeave={hideLens}
      />
      <div
        ref={lensBox}
        className="preview__lens"
        data-testid={`${testId}-lens-view`}
        aria-hidden="true"
        hidden
        style={{ width: LENS_WIDTH, height: LENS_HEIGHT }}
      >
        <canvas ref={lensCanvas} style={{ width: LENS_WIDTH, height: LENS_HEIGHT }} />
      </div>
    </section>
  );
}

const renderInMain: RenderPreview = (doc, variant, themePatch) =>
  window.cvApi.renderPreview(doc, variant, themePatch);

/**
 * The docked preview of a screen: the project's document (unsaved edits included), the given or active
 * variant in `locale`, the theme editor's unsaved changes — and a button that shows the same in the preview
 * window (ADR 0025). `windowSource` says what that window follows; by default this pane's variant and language.
 */
export function PreviewPane({
  locale,
  variant: given,
  hideTitle = false,
  title,
  testId = 'preview',
  windowSource,
  onRendered,
}: {
  locale: string;
  /** Defaults to the active variant. */
  variant?: Variant;
  hideTitle?: boolean;
  title?: string;
  testId?: string;
  windowSource?: PreviewSource;
  /** Receives each rendered PDF (parser view, ATS checks, page estimate). */
  onRendered?: (result: RenderedPreview) => void;
}) {
  const { t } = useTranslation();
  const doc = useProjectStore((s) => s.document);
  const active = useActiveVariant();
  const base = given ?? active;
  const variant = useMemo(() => (base ? inLocale(base, locale) : null), [base, locale]);
  const themePatch = useOutputSettings((s) => (variant ? draftFor(s.draft, variant.themeId) : undefined));
  const source: PreviewSource = windowSource ?? {
    origin: testId,
    kind: 'single',
    variantId: given?.id ?? null,
    locale,
  };
  // While the window shows this screen, it follows what this preview shows.
  const sourceKey = JSON.stringify(source);
  useEffect(() => {
    followSource(JSON.parse(sourceKey) as PreviewSource);
  }, [sourceKey]);
  return (
    <PreviewView
      doc={doc}
      variant={variant}
      themePatch={themePatch}
      render={renderInMain}
      hideTitle={hideTitle}
      {...(title !== undefined ? { title } : {})}
      testId={testId}
      {...(onRendered ? { onRendered } : {})}
      actions={
        <button
          type="button"
          className="button button--small"
          data-testid={`${testId}-open-window`}
          title={t('preview.openWindowHint')}
          onClick={() => {
            void usePreviewWindow
              .getState()
              .show(source)
              .catch(() => undefined);
          }}
        >
          {t('preview.openWindow')}
        </button>
      }
    />
  );
}
