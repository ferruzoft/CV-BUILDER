import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { PreviewWindowContent } from '@shared/ipc-contract';
import { applyUiLanguage } from '../i18n';
import { PreviewView, type RenderPreview } from './PreviewPane';

const renderHere: RenderPreview = (doc, variant, themePatch) => {
  const api = window.previewApi;
  if (!api) return Promise.reject(new Error('No preview bridge.'));
  return api.renderPreview(doc, variant, themePatch);
};

/**
 * The preview window's page (ADR 0025): what the main window publishes — one preview, or the two compared
 * variants side by side — always fitted to the window's width, without zoom or magnifier (the user found the
 * zoom there ran away and asked for it to go).
 */
export function PreviewWindowApp() {
  const { t } = useTranslation();
  const [content, setContent] = useState<PreviewWindowContent | null>(null);

  useEffect(() => {
    const api = window.previewApi;
    if (!api) return;
    let alive = true;
    const show = (next: PreviewWindowContent) => {
      if (!alive) return;
      void applyUiLanguage(next.language);
      setContent(next);
    };
    const stop = api.onContent(show);
    // Content published before this page loaded.
    void api
      .currentContent()
      .then((current) => {
        if (current) show(current);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
      stop();
    };
  }, []);

  useEffect(() => {
    document.title = content?.title ? `${content.title} — CV Builder` : 'CV Builder';
  }, [content?.title]);

  if (!content || content.panes.length === 0) {
    return (
      <main className="preview-window preview-window--empty" data-testid="preview-window">
        <p className="muted">{content ? t('previewWindow.noProject') : t('previewWindow.waiting')}</p>
      </main>
    );
  }
  return (
    <main
      className={`preview-window preview-window--${String(content.panes.length)}`}
      data-testid="preview-window"
      data-panes={content.panes.length}
    >
      {content.panes.map((pane, i) => (
        <PreviewView
          key={i}
          doc={pane.document}
          variant={pane.variant}
          themePatch={pane.themePatch}
          render={renderHere}
          title={pane.title}
          testId={`preview-window-${String(i)}`}
          tools={false}
        />
      ))}
    </main>
  );
}
