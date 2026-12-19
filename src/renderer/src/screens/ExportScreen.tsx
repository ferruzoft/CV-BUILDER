import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { renderFilename } from '@core/export/filename';
import { EXPORT_FORMATS, FORMAT_EXTENSION } from '@core/export/formats';
import { cleanKeywords } from '@core/export/pdf-metadata';
import { textWithFallback } from '@core/i18n/locales';
import { resolveCv } from '@core/resolver/resolve';
import { defaultVariant, PAGE_SIZES, type PageSize } from '@core/variants/schema';
import type { CvApi } from '@shared/api';
import { PreviewPane } from '../preview/PreviewPane';
import { selectThemePatch, useOutputSettings } from '../store/output-settings';
import { useProjectStore } from '../store/project-store';

type ExportResult = Awaited<ReturnType<CvApi['exportCv']>>;

function formatBytes(n: number): string {
  return n < 1024
    ? `${n} B`
    : n < 1024 * 1024
      ? `${(n / 1024).toFixed(1)} KB`
      : `${(n / 1024 / 1024).toFixed(2)} MB`;
}

export function ExportScreen() {
  const { t, i18n } = useTranslation();
  const ids = useId();
  const doc = useProjectStore((s) => s.document);
  const editLocale = useProjectStore((s) => s.editLocale);
  const settings = useOutputSettings();
  const [locale, setLocale] = useState(editLocale);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ExportResult | null>(null);

  const variant = useMemo(
    () => defaultVariant(locale, settings.themeId, settings.pageSize),
    [locale, settings.themeId, settings.pageSize],
  );
  const resolved = useMemo(() => (doc ? resolveCv(doc, variant) : null), [doc, variant]);
  if (!doc || !resolved) return null;

  const theme = settings.themes.find((th) => th.id === settings.themeId);
  const themeName = theme ? textWithFallback(theme.name, i18n.language, 'en') : settings.themeId;
  const fileName = renderFilename(settings.filenameTemplate, {
    name: doc.profile.name,
    variant: variant.name,
    locale,
    theme: settings.themeId,
    ext: FORMAT_EXTENSION[settings.format],
  });
  const meta = resolved.metadata;
  const metaRows: [string, string][] = [
    [t('export.meta.title'), meta.title],
    [t('export.meta.author'), meta.author],
    [t('export.meta.subject'), meta.subject],
    [t('export.meta.keywords'), cleanKeywords(meta.keywords).join(', ')],
    [t('export.meta.language'), meta.language],
    ...(settings.format === 'docx'
      ? ([
          [t('export.meta.description'), meta.description],
          [t('export.meta.category'), meta.category],
          [t('export.meta.lastModifiedBy'), meta.author],
        ] as [string, string][])
      : []),
    [t('export.meta.creator'), 'CV Builder'],
    ...meta.customProperties.map((p): [string, string] => [p.key, p.value]),
  ];

  const run = async () => {
    setBusy(true);
    setResult(null);
    try {
      await useProjectStore.getState().flush();
      const themePatch = selectThemePatch(useOutputSettings.getState());
      setResult(
        await window.cvApi.exportCv({
          document: doc,
          variant,
          format: settings.format,
          fileName,
          ...(themePatch ? { themePatch } : {}),
        }),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="export">
      <div className="export__form">
        <section className="card" aria-labelledby={`${ids}-what`}>
          <h2 id={`${ids}-what`}>{t('export.what')}</h2>
          <div className="field-row">
            <div className="field">
              <label className="field-label" htmlFor={`${ids}-locale`}>
                {t('export.language')}
              </label>
              <select
                id={`${ids}-locale`}
                data-testid="export-locale"
                value={locale}
                onChange={(e) => {
                  setLocale(e.target.value);
                }}
              >
                {doc.locales.available.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label className="field-label" htmlFor={`${ids}-theme`}>
                {t('export.theme')}
              </label>
              <select
                id={`${ids}-theme`}
                data-testid="export-theme"
                value={settings.themeId}
                onChange={(e) => {
                  settings.update({ themeId: e.target.value });
                }}
              >
                {settings.themes.map((th) => (
                  <option key={th.id} value={th.id}>
                    {textWithFallback(th.name, i18n.language, 'en')}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label className="field-label" htmlFor={`${ids}-page`}>
                {t('export.pageSize')}
              </label>
              <select
                id={`${ids}-page`}
                data-testid="export-page-size"
                value={settings.pageSize}
                onChange={(e) => {
                  settings.update({ pageSize: e.target.value as PageSize });
                }}
              >
                {PAGE_SIZES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <fieldset className="field">
            <legend className="field-label">{t('export.format')}</legend>
            <div className="format-list">
              {EXPORT_FORMATS.map((f) => (
                <label key={f} className="format-option">
                  <input
                    type="radio"
                    name={`${ids}-format`}
                    value={f}
                    data-testid={`export-format-${f}`}
                    checked={settings.format === f}
                    onChange={() => {
                      settings.update({ format: f });
                    }}
                  />
                  <span>
                    <strong>{t(`export.formats.${f}.name`)}</strong>
                    <span className="muted"> — {t(`export.formats.${f}.hint`)}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="field">
            <label className="field-label" htmlFor={`${ids}-template`}>
              {t('export.filenameTemplate')}
            </label>
            <input
              id={`${ids}-template`}
              data-testid="export-template"
              value={settings.filenameTemplate}
              onChange={(e) => {
                settings.update({ filenameTemplate: e.target.value });
              }}
              aria-describedby={`${ids}-template-help`}
            />
            <span id={`${ids}-template-help`} className="field-help">
              {t('export.filenameHelp')}
            </span>
            <p className="export__filename">
              {t('export.filenameResult')} <code data-testid="export-filename">{fileName}</code>
            </p>
          </div>
        </section>

        <section className="card" aria-labelledby={`${ids}-meta`}>
          <h2 id={`${ids}-meta`}>{t('export.metadataTitle')}</h2>
          <p className="muted">{t('export.metadataHint')}</p>
          <table className="meta-table" data-testid="export-metadata">
            <tbody>
              {metaRows.map(([k, v]) => (
                <tr key={k}>
                  <th scope="row">{k}</th>
                  <td>{v || <span className="badge badge--warning">{t('export.empty')}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {resolved.missingTranslations.length > 0 && (
            <p className="badge badge--warning">
              {t('preview.missing', { count: resolved.missingTranslations.length, locale })}
            </p>
          )}
        </section>

        {selectThemePatch(settings) && <p className="notice">{t('export.unsavedTheme')}</p>}
        <div className="export__actions">
          <button
            type="button"
            className="button button--primary"
            data-testid="export-run"
            disabled={busy}
            onClick={() => void run()}
          >
            {busy
              ? t('export.exporting')
              : t('export.run', { format: t(`export.formats.${settings.format}.name`) })}
          </button>
          <span className="muted">
            {themeName} · {settings.pageSize} · {locale}
          </span>
        </div>

        {result && <ExportResultCard result={result} />}
      </div>
      <aside className="export__preview">
        <PreviewPane locale={locale} />
      </aside>
    </div>
  );
}

function ExportResultCard({ result }: { result: ExportResult }) {
  const { t } = useTranslation();
  if (result.status === 'cancelled') return <p className="muted">{t('export.cancelled')}</p>;
  if (result.status === 'error') {
    return (
      <div className="notice notice--error" role="alert" data-testid="export-result" data-status="error">
        {t('export.failed', { message: result.message })}
      </div>
    );
  }
  const v = result.verification;
  return (
    <section
      className="card"
      aria-labelledby="export-result-title"
      data-testid="export-result"
      data-status="saved"
      data-verified={v.ok}
    >
      <h2 id="export-result-title">{t('export.saved')}</h2>
      <p>
        <code>{result.fileName}</code> · {formatBytes(result.size)}
        {result.pageCount !== null && <> · {t('preview.pages', { count: result.pageCount })}</>}
      </p>
      <p className={v.ok ? 'verify verify--ok' : 'verify verify--fail'} role="status">
        {v.ok ? t('export.verifyOk') : t('export.verifyFail', { count: v.mismatches.length })}
      </p>
      {v.mismatches.length > 0 && (
        <ul>
          {v.mismatches.map((m) => (
            <li key={m.field}>
              <strong>{m.field}</strong>: {t('export.expected')} “{m.expected}” · {t('export.found')} “
              {m.actual}”
            </li>
          ))}
        </ul>
      )}
      {v.pdf && (
        <details>
          <summary>{t('export.readBack')}</summary>
          <table className="meta-table">
            <tbody>
              {[
                ['Title', v.pdf.title],
                ['Author', v.pdf.author],
                ['Subject', v.pdf.subject],
                ['Keywords', v.pdf.keywords],
                ['Language', v.pdf.language],
                ['Creator', v.pdf.creator],
                ['Producer', v.pdf.producer],
                ['XMP', v.pdf.hasXmp ? '✓' : '—'],
                [t('export.tagged'), v.pdf.tagged ? '✓' : '—'],
                ...v.pdf.customProperties.map((p) => [p.key, p.value]),
              ].map(([k, val]) => (
                <tr key={k}>
                  <th scope="row">{k}</th>
                  <td>{val}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
      {v.docx && (
        <details>
          <summary>{t('export.readBack')}</summary>
          <table className="meta-table" data-testid="export-readback-docx">
            <tbody>
              {[
                [t('export.meta.title'), v.docx.title],
                [t('export.meta.author'), v.docx.author],
                [t('export.meta.subject'), v.docx.subject],
                [t('export.meta.keywords'), v.docx.keywords],
                [t('export.meta.description'), v.docx.description],
                [t('export.meta.category'), v.docx.category],
                [t('export.meta.language'), v.docx.language],
                [t('export.meta.lastModifiedBy'), v.docx.lastModifiedBy],
                [t('export.meta.creator'), v.docx.application],
                [t('export.embeddedFonts'), v.docx.embeddedFonts.join(', ') || '—'],
                [
                  t('export.picturesAlt'),
                  `${String(v.docx.picturesWithAltText)} / ${String(v.docx.pictures)}`,
                ],
                ...v.docx.customProperties.map((p) => [p.key, p.value]),
              ].map(([k, val]) => (
                <tr key={k}>
                  <th scope="row">{k}</th>
                  <td>{val}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
      {result.skippedProperties.length > 0 && (
        <p className="badge badge--warning">
          {t('export.skipped', { keys: result.skippedProperties.join(', ') })}
        </p>
      )}
      <button type="button" className="button" onClick={() => void window.cvApi.revealExport(result.path)}>
        {t('export.reveal')}
      </button>
    </section>
  );
}
