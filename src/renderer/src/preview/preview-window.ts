import i18next from 'i18next';
import { create } from 'zustand';
import { useOutputSettings } from '../store/output-settings';
import { useProjectStore } from '../store/project-store';
import {
  FOLLOW_ACTIVE,
  previewContent,
  type PreviewInputs,
  type PreviewSource,
} from '@shared/preview-content';

export { FOLLOW_ACTIVE, type PreviewSource } from '@shared/preview-content';

interface PreviewWindowState {
  open: boolean;
  source: PreviewSource;
  /** Shows `source` in the preview window, opening it (or bringing it to the front). */
  show: (source: PreviewSource) => Promise<void>;
}

export const usePreviewWindow = create<PreviewWindowState>()((set) => ({
  open: false,
  source: FOLLOW_ACTIVE,
  async show(source) {
    set({ source });
    await window.cvApi.openPreviewWindow();
  },
}));

/**
 * A screen's preview changed what it shows (another compared variant, another language): if the window
 * shows that screen, it follows.
 */
export function followSource(source: PreviewSource): void {
  const current = usePreviewWindow.getState().source;
  if (current.origin === source.origin && JSON.stringify(current) !== JSON.stringify(source)) {
    usePreviewWindow.setState({ source });
  }
}

/**
 * Keeps the preview window in step with the main window: while it is open, every change that alters what it
 * shows is published (shortly debounced; the window debounces its printing too). Returns a cleanup function.
 */
export function startPreviewWindowSync(): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let last: unknown[] = [];
  const inputs = (): PreviewInputs => {
    const project = useProjectStore.getState();
    const output = useOutputSettings.getState();
    return {
      doc: project.document,
      activeId: output.activeVariantId,
      editLocale: project.editLocale,
      draft: output.draft,
      source: usePreviewWindow.getState().source,
      language: i18next.language,
    };
  };
  const push = (force = false) => {
    if (!usePreviewWindow.getState().open) return;
    const now = inputs();
    // The stores change for many reasons (saving status, history…): publish only what changes the preview.
    const key = [now.doc, now.activeId, now.editLocale, now.draft, now.source, now.language];
    if (!force && key.every((v, i) => v === last[i])) return;
    last = key;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      void window.cvApi.publishPreviewWindow(previewContent(inputs())).catch(() => undefined);
    }, 150);
  };
  const stopState = window.cvApi.onPreviewWindowState(({ open }) => {
    usePreviewWindow.setState({ open });
    if (open) push(true);
  });
  const stops = [
    useProjectStore.subscribe(() => {
      push();
    }),
    useOutputSettings.subscribe(() => {
      push();
    }),
    usePreviewWindow.subscribe(() => {
      push();
    }),
  ];
  const onLanguage = () => {
    push();
  };
  i18next.on('languageChanged', onLanguage);
  return () => {
    if (timer) clearTimeout(timer);
    stopState();
    for (const stop of stops) stop();
    i18next.off('languageChanged', onLanguage);
  };
}
