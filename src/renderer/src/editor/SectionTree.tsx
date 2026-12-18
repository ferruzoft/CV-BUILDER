import { useTranslation } from 'react-i18next';
import type { TranslationGap } from '@core/i18n/translation-status';
import { setSectionVisible } from '@core/model/operations';
import { useProjectStore } from '../store/project-store';
import { useLabel } from './useLabel';

export function SectionTree({ gaps }: { gaps: readonly TranslationGap[] }) {
  const { t } = useTranslation();
  const label = useLabel();
  const doc = useProjectStore((s) => s.document);
  const selection = useProjectStore((s) => s.selection);
  const select = useProjectStore((s) => s.select);
  const apply = useProjectStore((s) => s.apply);
  if (!doc) return null;

  const gapCount = (sectionId: string | null) =>
    gaps.filter((g) =>
      sectionId === null
        ? g.target.area === 'profile'
        : 'sectionId' in g.target && g.target.sectionId === sectionId,
    ).length;

  const profileGaps = gapCount(null);
  return (
    <nav className="section-tree" aria-label={t('editor.structure')}>
      <ul>
        <li>
          <button
            type="button"
            className="section-tree__item"
            aria-current={selection.kind === 'profile' ? 'true' : undefined}
            data-testid="tree-profile"
            onClick={() => {
              select({ kind: 'profile' });
            }}
          >
            <span className="section-tree__name">{t('editor.profile')}</span>
            {profileGaps > 0 && <span className="badge badge--warning">{profileGaps}</span>}
          </button>
        </li>
      </ul>
      <h2 className="section-tree__heading">{t('editor.sections')}</h2>
      <ul>
        {doc.sections.map((section) => {
          const count = gapCount(section.id);
          const name = label(section.title) || section.id;
          const visibleId = `tree__${section.id}__visible`;
          return (
            <li key={section.id} className="section-tree__row">
              <button
                type="button"
                className={`section-tree__item${section.visible ? '' : ' section-tree__item--hidden'}`}
                aria-current={
                  selection.kind === 'section' && selection.sectionId === section.id ? 'true' : undefined
                }
                data-testid={`tree-${section.id}`}
                onClick={() => {
                  select({ kind: 'section', sectionId: section.id });
                }}
              >
                <span className="section-tree__name">{name}</span>
                <span className="section-tree__meta">
                  {section.items.length}
                  {count > 0 && <span className="badge badge--warning">{count}</span>}
                </span>
              </button>
              <input
                id={visibleId}
                type="checkbox"
                className="section-tree__toggle"
                checked={section.visible}
                aria-label={`${t('editor.visibleInCv')}: ${name}`}
                onChange={(e) => {
                  apply((d) => setSectionVisible(d, section.id, e.target.checked));
                }}
              />
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
