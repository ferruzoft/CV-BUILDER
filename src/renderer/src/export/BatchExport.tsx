import { useEffect, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { renderFilename, safeFileName, uniqueFileNames } from '@core/export/filename';
import {
  EXPORT_FORMATS,
  FORMAT_EXTENSION,
  themeResolveOptions,
  type ExportFormat,
} from '@core/export/formats';
import { textWithFallback } from '@core/i18n/locales';
import { metadataWarnings } from '@core/metadata/propose';
import type { CvDocument } from '@core/model/schema';
import { resolveCv } from '@core/resolver/resolve';
import { DEFAULT_FILENAME_TEMPLATE, inLocale } from '@core/variants/schema';
import type { CvApi } from '@shared/api';
import { useOutputSettings } from '../store/output-settings';
import { useProjectStore } from '../store/project-store';
import { formatBytes } from './ResultCard';
import { confirmAction, useFeedback } from '../feedback/feedback-store';

type BatchResult = Awaited<ReturnType<CvApi['exportBatch']>>;

function toggle<T>(list: T[], value: T, on: boolean): T[] {
  return on ? [...new Set([...list, value])] : list.filter((x) => x !== value);
}

export interface BatchJob {
  variant: ReturnType<typeof inLocale>;
  format: ExportFormat;
  fileName: string;
}

export interface BatchSelection {
  variants: string[];
  setVariants: (update: (list: string[]) => string[]) => void;
  locales: string[];
  setLocales: (update: (list: string[]) => string[]) => void;
  formats: ExportFormat[];
  setFormats: (update: (list: ExportFormat[]) => ExportFormat[]) => void;
  jobs: BatchJob[];
  running: boolean;
  progress: { done: number; total: number; fileName: string } | null;
  result: BatchResult | null;
  run: () => Promise<void>;
}

/**
 * What the batch will export, and the run itself (progress and results): kept by the Export screen, so it
 * survives switching tabs while a batch runs.
 */
export function useBatchSelection(doc: CvDocument | null): BatchSelection {
  const { t } = useTranslation();
  const [variants, setVariants] = useState<string[]>(() => doc?.variants.map((v) => v.id) ?? []);
  const [locales, setLocales] = useState<string[]>(() => (doc ? [doc.locales.default] : []));
  const [formats, setFormats] = useState<ExportFormat[]>(['pdf', 'docx']);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; fileName: string } | null>(null);
  const [result, setResult] = useState<BatchResult | null>(null);

  useEffect(
    () =>
      window.cvApi.onExportProgress((p) => {
        setProgress({ done: p.done, total: p.total, fileName: p.fileName });
      }),
    [],
  );

  const jobs = useMemo(() => {
    if (!doc) return [];
    return doc.variants
      .filter((v) => variants.includes(v.id))
      .flatMap((v) =>
        locales
          .filter((l) => doc.locales.available.includes(l))
          .flatMap((locale) =>
            formats.map((format) => ({
              variant: inLocale(v, locale),
              format,
              fileName: renderFilename(v.filenameTemplate ?? DEFAULT_FILENAME_TEMPLATE, {
                name: doc.profile.name,
                variant: v.name,
                locale,
                theme: v.themeId,
                ext: FORMAT_EXTENSION[format],
              }),
            })),
          ),
      );
  }, [doc, variants, locales, formats]);

  const run = async () => {
    if (!doc) return;
    // Ask first (ADR 0036): how many files, and that same-name files in the folder are replaced.
    const ok = await confirmAction({
      title: t('confirm.batch.title', { count: jobs.length }),
      body: t('confirm.batch.body'),
      confirmLabel: t('confirm.export'),
    });
    if (!ok) return;
    setRunning(true);
    setResult(null);
    setProgress({ done: 0, total: jobs.length, fileName: '' });
    try {
      await useProjectStore.getState().flush();
      const draft = useOutputSettings.getState().draft;
      const written = await window.cvApi.exportBatch({
        document: useProjectStore.getState().document ?? doc,
        jobs,
        ...(draft ? { themeDraft: draft } : {}),
      });
      setResult(written);
      if (written.status === 'done') {
        const saved = written.results.filter((r) => r.status === 'saved');
        const failed = written.results.length - saved.length;
        const unverified = saved.filter((r) => !r.verified).length;
        const first = saved[0];
        const actions = first
          ? [
              {
                label: t('done.openFolder'),
                testId: 'notice-open-folder',
                run: () => void window.cvApi.revealExport(first.path),
              },
            ]
          : [];
        // Anything not written, or written but not as meant, is not a success: that notice stays until closed.
        useFeedback.getState().notify(
          failed > 0 || unverified > 0
            ? {
                kind: 'error',
                text: t('done.batchProblems', { count: saved.length, failed, unverified }),
                actions,
              }
            : { kind: 'success', text: t('done.batch', { count: saved.length }), actions },
        );
      }
    } finally {
      setRunning(false);
    }
  };

  return {
    variants,
    setVariants,
    locales,
    setLocales,
    formats,
    setFormats,
    jobs,
    running,
    progress,
    result,
    run,
  };
}

/** The files a batch will write, listed beside the batch form — the final names, as main will write them. */
export function BatchPlan({ jobs }: { jobs: BatchJob[] }) {
  const { t } = useTranslation();
  const names = uniqueFileNames(jobs.map((j) => safeFileName(j.fileName, FORMAT_EXTENSION[j.format])));
  return (
    <section className="batch-plan" data-testid="batch-plan" data-count={jobs.length}>
      <h2>{t('batch.planTitle', { count: jobs.length })}</h2>
      {jobs.length === 0 ? (
        <p className="muted">{t('batch.planEmpty')}</p>
      ) : (
        <ul>
          {names.map((name) => (
            <li key={name}>
              <code>{name}</code>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * Before the batch: one row per variant and language with what could need attention — untranslated texts
 * and file-property warnings — and a way to fix them in the single-file tab.
 */
function BatchPreflight({
  doc,
  batch,
  onEdit,
}: {
  doc: CvDocument;
  batch: BatchSelection;
  onEdit: (variantId: string, locale: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const themes = useOutputSettings((s) => s.themes);
  const rows = useMemo(
    () =>
      doc.variants
        .filter((v) => batch.variants.includes(v.id))
        .flatMap((v) =>
          batch.locales
            .filter((l) => doc.locales.available.includes(l))
            .map((locale) => {
              const theme = themes.find((th) => th.id === v.themeId);
              const resolved = resolveCv(
                doc,
                inLocale(v, locale),
                theme ? themeResolveOptions({ manifest: theme.manifest, css: '', source: 'builtin' }) : {},
              );
              return {
                variant: v,
                locale,
                themeName: theme ? textWithFallback(theme.name, i18n.language, 'en') : v.themeId,
                missing: resolved.missingTranslations.length,
                warnings: metadataWarnings(resolved.metadata).length,
              };
            }),
        ),
    [doc, batch.variants, batch.locales, themes, i18n.language],
  );
  if (rows.length === 0) return null;
  return (
    <div className="batch-preflight" data-testid="batch-preflight">
      <h3>{t('batch.preflightTitle')}</h3>
      <p className="muted">{t('batch.preflightHint')}</p>
      <table className="meta-table">
        <thead>
          <tr>
            <th scope="col">{t('batch.variant')}</th>
            <th scope="col">{t('export.language')}</th>
            <th scope="col">{t('export.theme')}</th>
            <th scope="col">{t('batch.status')}</th>
            <th scope="col">
              <span className="visually-hidden">{t('batch.actions')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={`${row.variant.id}-${row.locale}`}
              data-testid={`batch-row-${row.variant.id}-${row.locale}`}
              data-ready={row.missing === 0 && row.warnings === 0}
            >
              <td>{row.variant.name}</td>
              <td>{row.locale}</td>
              <td>
                {row.themeName} · {row.variant.pageSize}
              </td>
              <td>
                {row.missing === 0 && row.warnings === 0 ? (
                  <span className="badge badge--ok">{t('batch.ready')}</span>
                ) : (
                  <>
                    {row.missing > 0 && (
                      <span className="badge badge--warning">
                        {t('batch.untranslated', { count: row.missing })}
                      </span>
                    )}{' '}
                    {row.warnings > 0 && (
                      <span className="badge badge--warning">
                        {t('batch.metaWarnings', { count: row.warnings })}
                      </span>
                    )}
                  </>
                )}
              </td>
              <td>
                <button
                  type="button"
                  className="button button--small"
                  data-testid={`batch-edit-${row.variant.id}-${row.locale}`}
                  onClick={() => {
                    onEdit(row.variant.id, row.locale);
                  }}
                >
                  {t('batch.editProperties')}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Batch export: variants × languages × formats into one folder, with progress and verification. */
export function BatchExport({
  doc,
  batch,
  onEdit,
}: {
  doc: CvDocument;
  batch: BatchSelection;
  onEdit: (variantId: string, locale: string) => void;
}) {
  const { t } = useTranslation();
  const ids = useId();
  const {
    variants,
    setVariants,
    locales,
    setLocales,
    formats,
    setFormats,
    jobs,
    running,
    progress,
    result,
    run,
  } = batch;
  return (
    <section className="card" aria-labelledby={`${ids}-title`} data-testid="export-batch">
      <h2 id={`${ids}-title`}>{t('batch.title')}</h2>
      <p className="muted">{t('batch.hint')}</p>
      <div className="batch-grid">
        <fieldset className="field">
          <legend className="field-label">{t('batch.variants')}</legend>
          {doc.variants.map((v) => (
            <label key={v.id} className="checkbox">
              <input
                type="checkbox"
                data-testid={`batch-variant-${v.id}`}
                checked={variants.includes(v.id)}
                onChange={(e) => {
                  setVariants((list) => toggle(list, v.id, e.target.checked));
                }}
              />
              <span>{v.name}</span>
            </label>
          ))}
        </fieldset>
        <fieldset className="field">
          <legend className="field-label">{t('batch.languages')}</legend>
          {doc.locales.available.map((l) => (
            <label key={l} className="checkbox">
              <input
                type="checkbox"
                data-testid={`batch-locale-${l}`}
                checked={locales.includes(l)}
                onChange={(e) => {
                  setLocales((list) => toggle(list, l, e.target.checked));
                }}
              />
              <span>{l}</span>
            </label>
          ))}
        </fieldset>
        <fieldset className="field">
          <legend className="field-label">{t('batch.formats')}</legend>
          {EXPORT_FORMATS.map((f) => (
            <label key={f} className="checkbox">
              <input
                type="checkbox"
                data-testid={`batch-format-${f}`}
                checked={formats.includes(f)}
                onChange={(e) => {
                  setFormats((list) => toggle(list, f, e.target.checked));
                }}
              />
              <span>{t(`export.formats.${f}.name`)}</span>
            </label>
          ))}
        </fieldset>
      </div>
      <BatchPreflight doc={doc} batch={batch} onEdit={onEdit} />
      <div className="export__actions">
        <button
          type="button"
          className="button button--primary"
          data-testid="batch-run"
          disabled={running || jobs.length === 0}
          onClick={() => void run()}
        >
          {t('batch.run', { count: jobs.length })}
        </button>
        {running && (
          <button
            type="button"
            className="button"
            data-testid="batch-cancel"
            onClick={() => void window.cvApi.cancelExportBatch()}
          >
            {t('batch.cancel')}
          </button>
        )}
      </div>
      {progress && (running || result) && (
        <div className="batch-progress">
          <progress
            data-testid="batch-progress"
            max={progress.total}
            value={progress.done}
            aria-label={t('batch.progress', { done: progress.done, total: progress.total })}
          />
          <span className="muted" role="status" aria-live="polite">
            {t('batch.progress', { done: progress.done, total: progress.total })}
            {progress.fileName ? ` · ${progress.fileName}` : ''}
          </span>
        </div>
      )}
      {result?.status === 'cancelled' && <p className="muted">{t('export.cancelled')}</p>}
      {result?.status === 'busy' && <p className="notice">{t('batch.busy')}</p>}
      {result?.status === 'done' && (
        <div data-testid="batch-results" data-count={result.results.length} data-cancelled={result.cancelled}>
          <p>
            {result.cancelled ? t('batch.stopped') : t('batch.done', { count: result.results.length })}{' '}
            <code>{result.folder}</code>
          </p>
          <table className="meta-table">
            <thead>
              <tr>
                <th scope="col">{t('export.fileName')}</th>
                <th scope="col">{t('batch.variant')}</th>
                <th scope="col">{t('export.language')}</th>
                <th scope="col">{t('batch.size')}</th>
                <th scope="col">{t('batch.check')}</th>
              </tr>
            </thead>
            <tbody>
              {result.results.map((r) => (
                <tr key={r.path} data-testid="batch-result" data-status={r.status} data-verified={r.verified}>
                  <td>
                    <code>{r.fileName}</code>
                  </td>
                  <td>{r.variantName}</td>
                  <td>{r.locale}</td>
                  <td>{r.status === 'saved' ? formatBytes(r.size) : '—'}</td>
                  <td>
                    {r.status === 'error'
                      ? t('export.failed', { message: r.message })
                      : r.verified
                        ? t('export.verifyOk')
                        : t('export.verifyFail', { count: r.mismatches.length })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
