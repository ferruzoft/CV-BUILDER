import { useTranslation } from 'react-i18next';
import { useProjectStore } from '../store/project-store';

export function SaveIndicator() {
  const { t } = useTranslation();
  const status = useProjectStore((s) => s.saveStatus);
  const error = useProjectStore((s) => s.saveError);
  return (
    <span
      className={`save-indicator save-indicator--${status}`}
      role="status"
      aria-live="polite"
      data-testid="save-status"
      data-status={status}
      title={error ?? undefined}
    >
      <span className="save-indicator__dot" aria-hidden="true" />
      {t(`save.${status}`)}
    </span>
  );
}
