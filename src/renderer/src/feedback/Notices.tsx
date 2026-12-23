import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useFeedback, type Notice } from './feedback-store';

/**
 * Where the window says an action worked (ADR 0036): bottom right, above everything. Success goes into a polite
 * live region that is always there, a problem into an alert inserted with it — so a notice is announced once. A success notice closes by itself,
 * but not while the pointer or the focus is on it; its actions (Undo, Show in folder) are real buttons, and after one
 * the focus goes back where it was before entering the notice.
 */
export function Notices() {
  const notice = useFeedback((s) => s.notice);
  return (
    <div className="notices" data-testid="notices">
      <div role="status" aria-live="polite">
        {notice?.kind === 'success' && <NoticeItem key={notice.id} notice={notice} />}
      </div>
      {/* An alert is announced when it is inserted with its text, so it exists only while there is one. */}
      {notice?.kind === 'error' && (
        <div role="alert">
          <NoticeItem key={notice.id} notice={notice} />
        </div>
      )}
    </div>
  );
}

function NoticeItem({ notice }: { notice: Notice }) {
  const { t } = useTranslation();
  const dismiss = useFeedback((s) => s.dismiss);
  const hold = useFeedback((s) => s.hold);
  const release = useFeedback((s) => s.release);
  const item = useRef<HTMLDivElement>(null);
  /** Where the focus was before it entered the notice. */
  const cameFrom = useRef<HTMLElement | null>(null);

  const close = () => {
    const back = cameFrom.current;
    dismiss();
    if (back?.isConnected) back.focus();
    else document.getElementById('main')?.focus();
  };

  return (
    <div
      ref={item}
      className={`notices__item notices__item--${notice.kind}`}
      data-testid="action-notice"
      data-kind={notice.kind}
      onMouseEnter={hold}
      onMouseLeave={() => {
        if (!item.current?.contains(document.activeElement)) release();
      }}
      onFocus={(e) => {
        if (!item.current?.contains(e.relatedTarget)) {
          cameFrom.current = e.relatedTarget instanceof HTMLElement ? e.relatedTarget : null;
        }
        hold();
      }}
      onBlur={(e) => {
        if (!item.current?.contains(e.relatedTarget)) release();
      }}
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
            close();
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
        onClick={close}
      >
        ✕
      </button>
    </div>
  );
}
