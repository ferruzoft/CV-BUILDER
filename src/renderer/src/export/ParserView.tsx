import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { extractText } from '../preview/pdf';
import { HelpTip } from '../help/HelpTip';

/**
 * "What the parser sees": the text of the generated PDF in the order a parser (or an ATS) reads it,
 * so the user can spot jumbled columns or missing text.
 */
export function ParserView({ pdf, onText }: { pdf: Uint8Array | null; onText?: (text: string) => void }) {
  const { t } = useTranslation();
  const [pages, setPages] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!pdf) return;
    let alive = true;
    extractText(pdf)
      .then((result) => {
        if (!alive) return;
        setPages(result);
        setError(null);
        onText?.(result.join('\n\n'));
      })
      .catch((e: unknown) => {
        if (alive) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      alive = false;
    };
  }, [pdf, onText]);

  if (!pdf || (!pages && !error)) return <p className="muted">{t('preview.rendering')}</p>;
  return (
    <section className="parser-view" aria-label={t('parser.title')}>
      <p className="muted">
        {t('parser.hint')} <HelpTip topic="parser" term={t('parser.title')} />
      </p>
      {error && <p className="field-error">{error}</p>}
      {pages?.map((text, i) => (
        <figure key={i} className="parser-view__page">
          <figcaption className="muted">{t('parser.page', { n: i + 1 })}</figcaption>
          <pre data-testid="parser-text">{text}</pre>
        </figure>
      ))}
    </section>
  );
}
