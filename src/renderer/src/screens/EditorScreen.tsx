import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { gapsPerLocale, translationGaps } from '@core/i18n/translation-status';
import { validateContent } from '@core/model/validate';
import { LocaleBar } from '../editor/LocaleBar';
import { ProfileForm } from '../editor/ProfileForm';
import { SectionForm } from '../editor/SectionForm';
import { SectionTree } from '../editor/SectionTree';
import { TranslationPanel } from '../editor/TranslationPanel';
import { fieldDomId, useProjectStore } from '../store/project-store';

export function EditorScreen() {
  const { t } = useTranslation();
  const doc = useProjectStore((s) => s.document);
  const selection = useProjectStore((s) => s.selection);
  const editLocale = useProjectStore((s) => s.editLocale);
  const focus = useProjectStore((s) => s.focus);

  const gaps = useMemo(() => (doc ? translationGaps(doc) : []), [doc]);
  const perLocale = useMemo(() => (doc ? gapsPerLocale(gaps, doc.locales.available) : {}), [doc, gaps]);
  const issues = useMemo(() => (doc ? validateContent(doc) : []), [doc]);

  // Move keyboard focus to the field targeted from the translations panel (after the card opens).
  useEffect(() => {
    if (!focus) return;
    const { sectionId, itemId, fieldId, index } = focus;
    // Bullets of a list field have ids "<field id>__<index>".
    const base = fieldDomId({
      ...(sectionId !== undefined ? { sectionId } : {}),
      ...(itemId !== undefined ? { itemId } : {}),
      ...(fieldId !== undefined ? { fieldId } : {}),
    });
    const id = index === undefined ? base : `${base}__${index}`;
    const frame = requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const el = document.getElementById(id) ?? document.getElementById(base);
        el?.scrollIntoView({ block: 'center' });
        el?.focus();
      }),
    );
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [focus]);

  if (!doc) return null;
  const section =
    selection.kind === 'section' ? doc.sections.find((s) => s.id === selection.sectionId) : undefined;

  return (
    <div className="editor">
      <div className="editor__toolbar">
        <LocaleBar pendingPerLocale={perLocale} />
        {issues.length > 0 && (
          <span className="badge badge--warning" data-testid="issue-count">
            {t('editor.issues', { count: issues.length })}
          </span>
        )}
      </div>
      {editLocale !== doc.locales.default && (
        <p className="editor__hint">{t('editor.translationOnlyHint', { locale: editLocale })}</p>
      )}
      <div className="editor__body">
        <SectionTree gaps={gaps} />
        <div className="editor__form">
          {section ? <SectionForm key={section.id} section={section} /> : <ProfileForm />}
        </div>
        <aside className="editor__aside">
          <TranslationPanel gaps={gaps} />
          <section className="preview-placeholder" aria-labelledby="preview-title">
            <h2 id="preview-title">{t('preview.title')}</h2>
            <p className="muted">{t('preview.comingIn')}</p>
          </section>
        </aside>
      </div>
    </div>
  );
}
