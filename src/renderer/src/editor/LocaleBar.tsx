import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { addLocale, removeLocale, setDefaultLocale, type LocaleChangeError } from '@core/model/operations';
import type { CvDocument } from '@core/model/schema';
import { useProjectStore } from '../store/project-store';
import { HelpTip } from '../help/HelpTip';
import { confirmAction } from '../feedback/feedback-store';
import { notifyUndoable } from '../feedback/undo-notice';

/** Tabs to pick the language being edited, plus add / remove / make-default. */
export function LocaleBar({ pendingPerLocale }: { pendingPerLocale: Record<string, number> }) {
  const { t } = useTranslation();
  const doc = useProjectStore((s) => s.document);
  const editLocale = useProjectStore((s) => s.editLocale);
  const setEditLocale = useProjectStore((s) => s.setEditLocale);
  const apply = useProjectStore((s) => s.apply);
  const [adding, setAdding] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState<LocaleChangeError | null>(null);
  if (!doc) return null;
  const { available, default: defaultLocale } = doc.locales;

  /** Runs an operation that may fail with a LocaleChangeError; shows the error instead of applying. */
  const tryApply = (op: (d: CvDocument) => CvDocument | LocaleChangeError): boolean => {
    // The document as it is now (a confirmation may have been open in between), as its own undo step.
    const current = useProjectStore.getState().document ?? doc;
    const result = op(current);
    if (typeof result === 'string') {
      setError(result);
      return false;
    }
    setError(null);
    apply(() => result, { checkpoint: true });
    return true;
  };

  return (
    <div className="locale-bar">
      <span className="locale-bar__label" id="locale-bar-label">
        {t('editor.contentLanguage')}
      </span>
      <HelpTip topic="contentLanguage" term={t('editor.contentLanguage')} />
      <div role="tablist" aria-labelledby="locale-bar-label" className="locale-bar__tabs">
        {available.map((locale) => (
          <button
            key={locale}
            type="button"
            role="tab"
            aria-selected={locale === editLocale}
            className="locale-tab"
            data-testid={`locale-${locale}`}
            onClick={() => {
              setEditLocale(locale);
            }}
          >
            {locale}
            {locale === defaultLocale && (
              <span className="locale-tab__default"> ({t('editor.defaultBadge')})</span>
            )}
            {(pendingPerLocale[locale] ?? 0) > 0 && (
              <span className="badge badge--warning">{pendingPerLocale[locale]}</span>
            )}
          </button>
        ))}
      </div>

      {editLocale !== defaultLocale && (
        <>
          <button
            type="button"
            className="button button--small"
            onClick={() => tryApply((d) => setDefaultLocale(d, editLocale))}
          >
            {t('editor.makeDefault')}
          </button>
          <button
            type="button"
            className="button button--small"
            data-testid="locale-remove"
            onClick={() => {
              const locale = editLocale;
              void (async () => {
                const ok = await confirmAction({
                  title: t('confirm.removeLanguage.title', { locale }),
                  body: t('confirm.removeLanguage.body'),
                  confirmLabel: t('confirm.remove'),
                  tone: 'danger',
                });
                if (!ok || !tryApply((d) => removeLocale(d, locale))) return;
                setEditLocale(defaultLocale);
                notifyUndoable(t('done.languageRemoved', { locale }), t('done.undo'));
              })();
            }}
          >
            {t('editor.removeLanguage', { locale: editLocale })}
          </button>
        </>
      )}

      {adding ? (
        <form
          className="locale-bar__add"
          onSubmit={(e) => {
            e.preventDefault();
            const value = code.trim();
            if (tryApply((d) => addLocale(d, value))) {
              setAdding(false);
              setCode('');
              setEditLocale(value);
            }
          }}
        >
          <label htmlFor="new-locale" className="visually-hidden">
            {t('editor.languageCode')}
          </label>
          <input
            id="new-locale"
            data-testid="new-locale-input"
            value={code}
            size={8}
            placeholder={t('editor.languageCodeHint')}
            onChange={(e) => {
              setCode(e.target.value);
            }}
          />
          <button type="submit" className="button button--small">
            {t('editor.add')}
          </button>
          <button
            type="button"
            className="button button--small"
            onClick={() => {
              setAdding(false);
            }}
          >
            {t('editor.cancel')}
          </button>
        </form>
      ) : (
        <button
          type="button"
          className="button button--small"
          data-testid="add-locale"
          onClick={() => {
            setAdding(true);
          }}
        >
          + {t('editor.addLanguage')}
        </button>
      )}
      {error && (
        <span className="field-error" role="alert">
          {t(`editor.localeError.${error}`)}
        </span>
      )}
    </div>
  );
}
