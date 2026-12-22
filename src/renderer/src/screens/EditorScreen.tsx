import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { gapsPerLocale, translationGaps } from '@core/i18n/translation-status';
import { validateContent } from '@core/model/validate';
import { LocaleBar } from '../editor/LocaleBar';
import { ProfileForm } from '../editor/ProfileForm';
import { SectionForm } from '../editor/SectionForm';
import { SectionTree } from '../editor/SectionTree';
import { TranslationPanel } from '../editor/TranslationPanel';
import { PreviewPane } from '../preview/PreviewPane';
import { ReadinessRing } from '../readiness/ReadinessRing';
import { useNavigation } from '../store/navigation';
import { fieldDomId, useProjectStore } from '../store/project-store';
import { FOLLOW_ACTIVE } from '../preview/preview-window';

/** The fold button's text without its arrow, for screen readers ("Hide", not "Hide rightwards arrow to bar"). */
function stripArrows(text: string): string {
  return text.replace(/[⇤⇥]/g, '').trim();
}

export function EditorScreen() {
  const { t } = useTranslation();
  const doc = useProjectStore((s) => s.document);
  const selection = useProjectStore((s) => s.selection);
  const editLocale = useProjectStore((s) => s.editLocale);
  const focus = useProjectStore((s) => s.focus);
  // Jumping to a field from the translations panel keeps that panel open.
  const asideTab = useNavigation((s) => s.editorAside);
  const setAsideTab = useNavigation((s) => s.setEditorAside);
  const folded = useNavigation((s) => s.editorAsideFolded);
  const setFolded = useNavigation((s) => s.setEditorAsideFolded);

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
        if (el) {
          el.scrollIntoView({ block: 'center' });
          el.focus();
        } else if (itemId !== undefined) {
          // A field with no element of its own (an empty list): at least show the item's card.
          document
            .querySelector(`[data-testid="item-${CSS.escape(itemId)}"]`)
            ?.scrollIntoView({ block: 'center' });
        }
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
        <ReadinessRing locale={editLocale} compact />
        {issues.length > 0 && (
          <span className="badge badge--warning" data-testid="issue-count">
            {t('editor.issues', { count: issues.length })}
          </span>
        )}
      </div>
      {editLocale !== doc.locales.default && (
        <p className="editor__hint">{t('editor.translationOnlyHint', { locale: editLocale })}</p>
      )}
      <div className={`editor__body${folded ? ' editor__body--folded' : ''}`}>
        <SectionTree gaps={gaps} />
        <div className="editor__form">
          {section ? <SectionForm key={section.id} section={section} /> : <ProfileForm />}
        </div>
        <aside
          className={`editor__aside${folded ? ' editor__aside--folded' : ''}`}
          data-testid="editor-aside"
          data-folded={folded}
        >
          <div className="aside-head">
            <div role="tablist" aria-label={t('preview.title')} className="aside-tabs" hidden={folded}>
              {(['preview', 'translations'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  id={`aside-tab-${tab}`}
                  aria-selected={asideTab === tab}
                  aria-controls={`aside-panel-${tab}`}
                  className="aside-tabs__tab"
                  data-testid={`aside-tab-${tab}`}
                  onClick={() => {
                    setAsideTab(tab);
                  }}
                >
                  {t(`aside.${tab}`)}
                  {tab === 'translations' && gaps.length > 0 && (
                    <span className="badge badge--warning">{gaps.length}</span>
                  )}
                </button>
              ))}
            </div>
            {/*
              One toggle that stays in the page (outside the tablist, which may hold only tabs), so keyboard focus
              stays on it when the panel folds or unfolds. The arrow is decoration: the spoken name leaves it out.
            */}
            <button
              type="button"
              className="button button--small aside-fold"
              aria-expanded={!folded}
              aria-controls="aside-panel-preview aside-panel-translations"
              aria-label={stripArrows(t(folded ? 'aside.unfold' : 'aside.fold'))}
              data-testid={folded ? 'aside-unfold' : 'aside-fold'}
              title={t(folded ? 'aside.unfoldHint' : 'aside.foldHint')}
              onClick={() => {
                setFolded(!folded);
              }}
            >
              {t(folded ? 'aside.unfold' : 'aside.fold')}
            </button>
          </div>
          {/* Folded panels stay mounted: the preview keeps telling the readiness score the CV's length. */}
          <div
            role="tabpanel"
            id="aside-panel-preview"
            aria-labelledby="aside-tab-preview"
            hidden={folded || asideTab !== 'preview'}
          >
            <PreviewPane locale={editLocale} hideTitle windowSource={FOLLOW_ACTIVE} />
          </div>
          <div
            role="tabpanel"
            id="aside-panel-translations"
            aria-labelledby="aside-tab-translations"
            hidden={folded || asideTab !== 'translations'}
          >
            <TranslationPanel gaps={gaps} />
          </div>
        </aside>
      </div>
    </div>
  );
}
