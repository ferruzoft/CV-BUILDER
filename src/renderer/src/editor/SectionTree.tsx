import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TranslationGap } from '@core/i18n/translation-status';
import { setSectionVisible } from '@core/model/operations';
import { SECTION_TYPES, type SectionType } from '@core/model/schema';
import { addSection, moveSectionTo } from '@core/model/structure';
import { useProjectStore } from '../store/project-store';
import { DragHandle, SortableList } from './SortableList';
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
      <SortableList
        items={doc.sections}
        rowClassName={() => 'section-tree__row'}
        rowTestId={(s) => `tree-row-${s.id}`}
        onMove={(id, to) => {
          apply((d) => moveSectionTo(d, id, to), { checkpoint: true });
        }}
      >
        {(section, handle) => {
          const count = gapCount(section.id);
          const name = label(section.title) || section.id;
          const visibleId = `tree__${section.id}__visible`;
          return (
            <>
              <DragHandle handle={handle} label={t('editor.dragSection', { name })} />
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
            </>
          );
        }}
      </SortableList>
      <NewSection />
    </nav>
  );
}

function NewSection() {
  const { t } = useTranslation();
  const ids = useId();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [type, setType] = useState<SectionType>('entries');
  const editLocale = useProjectStore((s) => s.editLocale);

  if (!open) {
    return (
      <button
        type="button"
        className="button button--small section-tree__add"
        data-testid="tree-add-section"
        onClick={() => {
          setOpen(true);
        }}
      >
        + {t('structure.newSection')}
      </button>
    );
  }
  const create = () => {
    const name = title.trim();
    if (name === '') return;
    let created = '';
    useProjectStore.getState().apply(
      (d) => {
        const result = addSection(d, type, { [editLocale]: name });
        created = result.sectionId;
        return result.doc;
      },
      { checkpoint: true },
    );
    if (created) useProjectStore.getState().select({ kind: 'section', sectionId: created });
    setOpen(false);
    setTitle('');
  };
  return (
    <form
      className="new-section"
      aria-label={t('structure.newSection')}
      onSubmit={(e) => {
        e.preventDefault();
        create();
      }}
    >
      <label className="field" htmlFor={`${ids}-title`}>
        <span className="field-label">{t('structure.sectionTitle', { locale: editLocale })}</span>
        <input
          id={`${ids}-title`}
          data-testid="new-section-title"
          value={title}
          autoFocus
          maxLength={80}
          onChange={(e) => {
            setTitle(e.target.value);
          }}
        />
      </label>
      <label className="field" htmlFor={`${ids}-type`}>
        <span className="field-label">{t('structure.sectionType')}</span>
        <select
          id={`${ids}-type`}
          data-testid="new-section-type"
          value={type}
          onChange={(e) => {
            setType(e.target.value as SectionType);
          }}
        >
          {SECTION_TYPES.map((st) => (
            <option key={st} value={st}>
              {t(`editor.sectionType.${st}`)}
            </option>
          ))}
        </select>
        <span className="field-help">{t(`structure.typeHelp.${type}`)}</span>
      </label>
      <div className="button-row">
        <button
          type="submit"
          className="button button--primary button--small"
          data-testid="new-section-create"
          disabled={title.trim() === ''}
        >
          {t('structure.create')}
        </button>
        <button
          type="button"
          className="button button--small"
          onClick={() => {
            setOpen(false);
          }}
        >
          {t('structure.cancel')}
        </button>
      </div>
    </form>
  );
}
