import { useTranslation } from 'react-i18next';
import { isFilled } from '@core/i18n/locales';

interface Props {
  /** Reference text in the default locale (shown when editing another locale). */
  reference?: string | undefined;
  referenceLocale: string;
  editLocale: string;
  missing: readonly string[];
}

/** "Reference (en): …" under a translatable input, plus a "Missing: es, pt" badge. */
export function TranslationHint({ reference, referenceLocale, editLocale, missing }: Props) {
  const { t } = useTranslation();
  const showReference = editLocale !== referenceLocale && isFilled(reference);
  if (!showReference && missing.length === 0) return null;
  return (
    <div className="translation-hint">
      {missing.length > 0 && (
        <span className="badge badge--warning" data-testid="missing-badge">
          {t('editor.missingIn', { locales: missing.join(', ') })}
        </span>
      )}
      {showReference && (
        <p className="translation-hint__reference">
          <span className="translation-hint__label">
            {t('editor.reference', { locale: referenceLocale })}
          </span>{' '}
          {reference}
        </p>
      )}
    </div>
  );
}
