import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useFeedback } from './feedback-store';

/**
 * The window's one confirmation dialog (ADR 0036). A native modal `<dialog>`: the rest of the window is inert,
 * Escape cancels, and focus returns to the button that asked. Cancel comes first and has the focus, so a hurried
 * Enter never deletes anything.
 */
export function ConfirmDialog() {
  const { t } = useTranslation();
  const ids = useId();
  const confirming = useFeedback((s) => s.confirming);
  const answer = useFeedback((s) => s.answer);
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (confirming && !element.open) {
      element.showModal();
      cancel.current?.focus();
    } else if (!confirming && element.open) {
      element.close();
    }
  }, [confirming]);

  return (
    <dialog
      ref={dialog}
      className="confirm-dialog"
      aria-labelledby={`${ids}-title`}
      aria-describedby={confirming?.body ? `${ids}-body` : undefined}
      data-testid="confirm-dialog"
      onCancel={(event) => {
        // Escape: answer "no" through the store, which closes the dialog.
        event.preventDefault();
        answer(false);
      }}
    >
      {confirming && (
        <>
          <h2 id={`${ids}-title`}>{confirming.title}</h2>
          {confirming.body && <p id={`${ids}-body`}>{confirming.body}</p>}
          <div className="button-row confirm-dialog__actions">
            <button
              ref={cancel}
              type="button"
              className="button"
              data-testid="confirm-cancel"
              onClick={() => {
                answer(false);
              }}
            >
              {t('confirm.cancel')}
            </button>
            <button
              type="button"
              className={
                confirming.tone === 'danger' ? 'button button--danger-solid' : 'button button--primary'
              }
              data-testid="confirm-ok"
              onClick={() => {
                answer(true);
              }}
            >
              {confirming.confirmLabel}
            </button>
          </div>
        </>
      )}
    </dialog>
  );
}
