import { useTranslation } from 'react-i18next';
import { useProjectStore } from '../store/project-store';

export function NoticeBanner() {
  const { t } = useTranslation();
  const notice = useProjectStore((s) => s.notice);
  const dismiss = useProjectStore((s) => s.dismissNotice);
  if (!notice) return null;
  return (
    <div
      className={`notice notice--${notice.kind}`}
      role={notice.kind === 'error' ? 'alert' : 'status'}
      data-testid="notice"
    >
      <span>{t(notice.key, notice.params ?? {})}</span>
      <button
        type="button"
        className="button button--icon"
        aria-label={t('notice.dismiss')}
        onClick={dismiss}
      >
        ✕
      </button>
    </div>
  );
}
