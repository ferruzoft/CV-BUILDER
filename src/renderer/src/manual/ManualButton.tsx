import { useTranslation } from 'react-i18next';

/** Opens the user manual in its own window, in the interface language (ADR 0027). */
export function ManualButton({
  testId,
  variant = 'button',
}: {
  testId: string;
  variant?: 'button' | 'link';
}) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      className={variant === 'link' ? 'button--link' : 'button'}
      data-testid={testId}
      title={t('manual.openHint')}
      onClick={() => void window.cvApi.openManual().catch(() => undefined)}
    >
      <span aria-hidden="true">📖</span> {t('manual.open')}
    </button>
  );
}
