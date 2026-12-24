import { useTranslation } from 'react-i18next';
import { ImportProblemList } from '../import/ImportProblemList';
import { LeftOutList } from '../import/LeftOutList';
import { failureText } from '../import/problem-text';
import { useProjectStore } from '../store/project-store';

export function NoticeBanner() {
  const { t } = useTranslation();
  const notice = useProjectStore((s) => s.notice);
  const dismiss = useProjectStore((s) => s.dismissNotice);
  if (!notice) return null;
  const { failure, leftOut } = notice;
  const hasLeftOut = leftOut !== undefined && leftOut.count > 0;
  return (
    <>
      <div
        className={`notice notice--${notice.kind}`}
        role={notice.kind === 'error' ? 'alert' : 'status'}
        data-testid="notice"
      >
        <span>
          {failure ? failureText(t, failure) : t(notice.key, notice.params ?? {})}
          {hasLeftOut && (
            <>
              <br />
              {t('leftOut.notice')}
            </>
          )}
        </span>
        <button
          type="button"
          className="button button--icon"
          aria-label={t('notice.dismiss')}
          onClick={dismiss}
        >
          ✕
        </button>
      </div>
      {/* Beside the alert, not in it: a screen reader announces the sentence, and the list is read when wanted. */}
      {failure && <ImportProblemList failure={failure} />}
      {hasLeftOut && <LeftOutList leftOut={leftOut} />}
    </>
  );
}
