import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { readPdfFacts } from '@core/ats/pdf-facts';
import { readDocxMetadata } from '@core/export/docx-metadata';
import { readPdfMetadata } from '@core/export/pdf-metadata';

/** A reason of our own, already in the interface language. */
class InspectRefusal extends Error {}

type Rows = [string, string][];

const MAX_BYTES = 30 * 1024 * 1024;

/**
 * "Inspect file": shows the properties that any PDF or DOCX currently carries. The file is read here,
 * in the sandboxed renderer — an untrusted file is never parsed by the privileged main process.
 */
export function InspectFile() {
  const { t } = useTranslation();
  const ids = useId();
  const input = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<Rows | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');

  const inspect = async (file: File) => {
    setRows(null);
    setError(null);
    setName(file.name);
    try {
      if (file.size > MAX_BYTES) throw new InspectRefusal(t('inspect.tooLarge'));
      const bytes = new Uint8Array(await file.arrayBuffer());
      const head = new TextDecoder('latin1').decode(bytes.subarray(0, 5));
      if (head === '%PDF-') {
        const m = await readPdfMetadata(bytes);
        const facts = await readPdfFacts(bytes);
        setRows([
          // In the interface language, like the Word rows below (they used to show the PDF's own key names).
          [t('export.meta.title'), m.title],
          [t('export.meta.author'), m.author],
          [t('export.meta.subject'), m.subject],
          [t('export.meta.keywords'), m.keywords],
          [t('export.meta.creator'), m.creator],
          [t('inspect.producer'), m.producer],
          [t('export.meta.language'), m.language],
          [t('inspect.created'), m.creationDate ?? ''],
          [t('inspect.modified'), m.modificationDate ?? ''],
          ['XMP', m.hasXmp ? '✓' : '—'],
          [t('export.tagged'), m.tagged ? '✓' : '—'],
          [t('inspect.pages'), String(m.pageCount)],
          [t('inspect.fontsEmbedded'), facts.fontsEmbedded === null ? '—' : facts.fontsEmbedded ? '✓' : '✗'],
          ...m.customProperties.map((p): [string, string] => [p.key, p.value]),
        ]);
      } else if (head.startsWith('PK')) {
        const m = await readDocxMetadata(bytes);
        setRows([
          [t('export.meta.title'), m.title],
          [t('export.meta.author'), m.author],
          [t('export.meta.subject'), m.subject],
          [t('export.meta.keywords'), m.keywords],
          [t('export.meta.description'), m.description],
          [t('export.meta.category'), m.category],
          [t('export.meta.language'), m.language],
          [t('export.meta.lastModifiedBy'), m.lastModifiedBy],
          [t('export.meta.creator'), m.application],
          [t('inspect.created'), m.created],
          [t('inspect.modified'), m.modified],
          [t('export.embeddedFonts'), m.embeddedFonts.join(', ') || '—'],
          [t('export.picturesAlt'), `${String(m.picturesWithAltText)} / ${String(m.pictures)}`],
          ...m.customProperties.map((p): [string, string] => [p.key, p.value]),
        ]);
      } else {
        throw new InspectRefusal(t('inspect.unsupported'));
      }
    } catch (e) {
      // The parsers' own messages are English and technical (one even carries a web address): the person gets
      // one sentence in their language instead (SA-20261223-09).
      setError(e instanceof InspectRefusal ? e.message : t('inspect.unreadable'));
    }
  };

  return (
    <section className="card" aria-labelledby={`${ids}-title`} data-testid="export-inspect">
      <h2 id={`${ids}-title`}>{t('inspect.title')}</h2>
      <p className="muted">{t('inspect.hint')}</p>
      {/*
        The browser's own file input would label itself in the system's language ("Seleccionar archivo" in an
        English interface): a button of the app opens the same picker, and the input stays out of sight.
      */}
      <button
        type="button"
        className="button"
        data-testid="inspect-choose"
        onClick={() => {
          input.current?.click();
        }}
      >
        {t('inspect.choose')}
      </button>
      <input
        ref={input}
        type="file"
        hidden
        accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        data-testid="inspect-input"
        aria-label={t('inspect.choose')}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void inspect(file);
          e.target.value = '';
        }}
      />
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      {rows && (
        <table className="meta-table" data-testid="inspect-result" aria-label={name}>
          <caption className="muted">{name}</caption>
          <tbody>
            {rows.map(([k, v], i) => (
              <tr key={`${k}-${String(i)}`}>
                <th scope="row">{k}</th>
                <td>{v || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
