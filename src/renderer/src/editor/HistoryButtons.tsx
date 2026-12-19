import { useTranslation } from 'react-i18next';
import { useProjectStore } from '../store/project-store';

const isMac = navigator.userAgent.includes('Mac');

/** Undo / Redo for every change to the project (the Edit menu and its shortcuts do the same). */
export function HistoryButtons() {
  const { t } = useTranslation();
  const canUndo = useProjectStore((s) => s.past.length > 0);
  const canRedo = useProjectStore((s) => s.future.length > 0);
  const undoKeys = isMac ? '⌘Z' : 'Ctrl+Z';
  const redoKeys = isMac ? '⇧⌘Z' : 'Ctrl+Y';
  return (
    <div className="history-buttons" role="group" aria-label={t('history.label')}>
      <button
        type="button"
        className="button button--small"
        data-testid="history-undo"
        disabled={!canUndo}
        title={`${t('history.undo')} (${undoKeys})`}
        onClick={() => {
          useProjectStore.getState().undo();
        }}
      >
        ↶ {t('history.undo')}
      </button>
      <button
        type="button"
        className="button button--small"
        data-testid="history-redo"
        disabled={!canRedo}
        title={`${t('history.redo')} (${redoKeys})`}
        onClick={() => {
          useProjectStore.getState().redo();
        }}
      >
        ↷ {t('history.redo')}
      </button>
    </div>
  );
}
