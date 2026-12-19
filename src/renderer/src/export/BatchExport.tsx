import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { renderFilename } from '@core/export/filename';
import { EXPORT_FORMATS, FORMAT_EXTENSION, type ExportFormat } from '@core/export/formats';
import type { CvDocument } from '@core/model/schema';
import { DEFAULT_FILENAME_TEMPLATE, inLocale } from '@core/variants/schema';
import type { CvApi } from '@shared/api';
import { useOutputSettings } from '../store/output-settings';
import { useProjectStore } from '../store/project-store';
import { formatBytes } from './ResultCard';

type BatchResult = Awaited<ReturnType<CvApi['exportBatch']>>;

function toggle<T>(list: T[], value: T, on: boolean): T[] {
  return on ? [...new Set([...list, value])] : list.filter((x) => x !== value);
}

/** Batch export: variants × languages × formats into one folder, with progress and verification. */
export function BatchExport({ doc }: { doc: CvDocument }) {
  const { t } = useTranslation();
  const ids = useId();
  const [variants, setVariants] = useState<string[]>(() => doc.variants.map((v) => v.id));
  const [locales, setLocales] = useState<string[]>(() => [doc.locales.default]);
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

  const chosen = doc.variants.filter((v) => variants.includes(v.id));
  const jobs = chosen.flatMap((v) =>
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

  const run = async () => {
    setRunning(true);
    setResult(null);
    setProgress({ done: 0, total: jobs.length, fileName: '' });
    try {
      await useProjectStore.getState().flush();
      const draft = useOutputSettings.getState().draft;
      setResult(
        await window.cvApi.exportBatch({
          document: useProjectStore.getState().document ?? doc,
          jobs,
          ...(draft ? { themeDraft: draft } : {}),
        }),
      );
    } finally {
      setRunning(false);
    }
  };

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
