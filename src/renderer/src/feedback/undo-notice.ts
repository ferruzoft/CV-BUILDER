import { useProjectStore } from '../store/project-store';
import { notifySuccess } from './feedback-store';

/**
 * Reports an editor change that just happened, with an Undo button (ADR 0036). Undo only acts while the document is
 * still the one this change produced: after another edit it would undo that edit instead, so it does nothing.
 */
export function notifyUndoable(text: string, undoLabel: string): void {
  const after = useProjectStore.getState().document;
  notifySuccess(text, [
    {
      label: undoLabel,
      testId: 'notice-undo',
      run: () => {
        if (useProjectStore.getState().document === after) useProjectStore.getState().undo();
      },
    },
  ]);
}
