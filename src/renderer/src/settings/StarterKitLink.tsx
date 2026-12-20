import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isUiLanguage } from '../i18n';

/**
 * "Download an example (zip)": the starter kit in the interface language — an example JSON to fill in, a
 * guide and a prompt to convert an existing CV with an AI assistant (ADR 0023).
 */
export function StarterKitLink() {
  const { t, i18n } = useTranslation();
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const save = async () => {
    setMessage(null);
    const language = isUiLanguage(i18n.language) ? i18n.language : 'en';
    const result = await window.cvApi.saveStarterKit(language);
    if (result.status === 'saved')
      setMessage({ kind: 'ok', text: t('starterKit.saved', { file: result.fileName }) });
    else if (result.status === 'error') setMessage({ kind: 'error', text: t('starterKit.error') });
  };

  return (
    <span className="starter-kit">
      <button
        type="button"
        className="button button--link"
        data-testid="starter-kit"
        onClick={() => void save()}
      >
        {t('starterKit.download')}
      </button>
      {message && (
        <span
          className={message.kind === 'error' ? 'field-error' : 'muted'}
          role={message.kind === 'error' ? 'alert' : 'status'}
          data-testid="starter-kit-result"
          data-kind={message.kind}
        >
          {message.text}
        </span>
      )}
    </span>
  );
}
