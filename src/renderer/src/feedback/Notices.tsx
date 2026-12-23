import { useTranslation } from 'react-i18next';
import { useFeedback } from './feedback-store';

/**
 * Where the window says an action worked (ADR 0036): bottom right, above everything, announced politely to screen
 * readers (an error assertively). Its actions — Open folder, Undo — are real buttons reachable with the keyboard.
 */
export function Notices() {
  const { t } = useTranslation();
  const notice = useFeedback((s) => s.notice);
  const dismiss = useFeedback((s) => s.dismiss);
  return (
    <div className="notices" role="status" aria-live="polite" data-testid="notices">
      {notice && (
        <div
          key={notice.id}
          className={`notices__item notices__item--${notice.kind}`}
          role={notice.kind === 'error' ? 'alert' : undefined}
          data-testid="action-notice"
          data-kind={notice.kind}
        >
          <span className="notices__text" data-testid="action-notice-text">
            {notice.text}
          </span>
          {notice.actions.map((action) => (
            <button
              key={action.testId}
              type="button"
              className="button button--small"
              data-testid={action.testId}
              onClick={() => {
                action.run();
                dismiss();
              }}
            >
              {action.label}
            </button>
          ))}
          <button
            type="button"
            className="button button--icon"
            aria-label={t('notice.dismiss')}
            data-testid="action-notice-close"
            onClick={dismiss}
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}
