import { useTranslation } from 'react-i18next';
import type { CvApi } from '@shared/api';

export type ExportResult = Awaited<ReturnType<CvApi['exportCv']>>;

export function formatBytes(n: number): string {
  return n < 1024
    ? `${n} B`
    : n < 1024 * 1024
      ? `${(n / 1024).toFixed(1)} KB`
      : `${(n / 1024 / 1024).toFixed(2)} MB`;
}

/** What was written and what the file contains after reading it back. */
export function ExportResultCard({ result }: { result: ExportResult }) {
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
