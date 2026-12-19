import { useTranslation } from 'react-i18next';
import { missingLocalesForValue } from '@core/i18n/translation-status';
import {
  addItem,
  setSectionFootnote,
  setSectionSortMode,
  setSectionTitle,
  setSectionVisible,
} from '@core/model/operations';
import { field as makeField } from '@core/model/presets';
import type { Section } from '@core/model/schema';
import { orderedItems } from '@core/sorting/entries';
import { fieldDomId, useProjectStore } from '../store/project-store';
import { LocalizedTextInput } from './fields/inputs';
import { ItemCard } from './ItemCard';
import { SectionStructure } from './SectionStructure';
import { DragHandle, SortableList } from './SortableList';
import { moveItemToDisplayed } from '@core/model/structure';

// Pseudo field definitions so section-level texts reuse the translation badge logic.
const titleField = makeField({ id: 'title', label: {}, type: 'text', translatable: true });

export function SectionForm({ section }: { section: Section }) {
  const { t } = useTranslation();
  const apply = useProjectStore((s) => s.apply);
  const focusOn = useProjectStore((s) => s.focusOn);
  const editLocale = useProjectStore((s) => s.editLocale);
  const locales = useProjectStore((s) => s.document?.locales);
  if (!locales) return null;
  const ctx = { editLocale, defaultLocale: locales.default };
  const titleId = fieldDomId({ sectionId: section.id, fieldId: 'title' });
  const footnoteId = fieldDomId({ sectionId: section.id, fieldId: 'footnote' });
  const visibleId = `${section.id}__section-visible`;
  const sortId = `${section.id}__sort`;
  const hasDates = section.fields.some((f) => f.type === 'date' || f.type === 'dateRange');
  const items = orderedItems(section);

  return (
    <section
      className="section-form"
      aria-labelledby={`${section.id}__heading`}
      data-testid={`section-form-${section.id}`}
    >
      <div className="section-form__header">
        <h2 id={`${section.id}__heading`}>
          {section.title[editLocale] ?? section.title[locales.default] ?? section.id}
        </h2>
        <span className="badge">{t(`editor.sectionType.${section.type}`)}</span>
      </div>

      <div className="field">
        <label className="field-label" htmlFor={titleId}>
          {t('editor.sectionTitle')}
        </label>
        <LocalizedTextInput
          id={titleId}
          value={section.title}
          ctx={ctx}
          missing={missingLocalesForValue(titleField, section.title, locales.available)}
          onChange={(v) => {
            apply((d) => setSectionTitle(d, section.id, editLocale, v[editLocale] ?? ''));
          }}
        />
      </div>

      <div className="section-form__options">
        <label className="checkbox" htmlFor={visibleId}>
          <input
            id={visibleId}
            type="checkbox"
            checked={section.visible}
            onChange={(e) => {
              apply((d) => setSectionVisible(d, section.id, e.target.checked));
            }}
          />
          {t('editor.visibleInCv')}
        </label>
        {hasDates && (
          <label htmlFor={sortId} className="inline-field">
            {t('editor.sortMode')}
            <select
              id={sortId}
              value={section.sortMode}
              onChange={(e) => {
                apply((d) =>
                  setSectionSortMode(d, section.id, e.target.value === 'auto' ? 'auto' : 'manual'),
                );
              }}
            >
              <option value="auto">{t('editor.sortAuto')}</option>
              <option value="manual">{t('editor.sortManual')}</option>
            </select>
          </label>
        )}
      </div>

      <SectionStructure key={`structure-${section.id}`} section={section} />

      <h3>{t('editor.items')}</h3>
      {items.length === 0 ? (
        <p className="muted">{t('editor.noItems')}</p>
      ) : (
        <SortableList
          items={items}
          className="item-list"
          rowClassName={() => 'item-list__row'}
          onMove={(id, to) => {
            apply((d) => moveItemToDisplayed(d, section.id, id, to), { checkpoint: true });
          }}
        >
          {(item, handle, index) => (
            <>
              <DragHandle handle={handle} label={t('editor.dragItem')} />
              <ItemCard section={section} item={item} index={index} count={items.length} />
            </>
          )}
        </SortableList>
      )}
      <button
        type="button"
        className="button"
        data-testid="add-item"
        onClick={() => {
          let created = '';
          apply((d) => {
            const result = addItem(d, section.id);
            created = result.itemId;
            return result.doc;
          });
          const first = section.fields[0];
          if (created && first) focusOn({ sectionId: section.id, itemId: created, fieldId: first.id });
        }}
      >
        + {t('editor.addItem')}
      </button>

      {(section.footnote !== undefined || section.type === 'ratedList') && (
        <div className="field section-form__footnote">
          <label className="field-label" htmlFor={footnoteId}>
            {t('editor.footnote')}
          </label>
          <LocalizedTextInput
            id={footnoteId}
            value={section.footnote}
            ctx={ctx}
            multiline
            missing={missingLocalesForValue(titleField, section.footnote, locales.available)}
            onChange={(v) => {
              apply((d) => setSectionFootnote(d, section.id, editLocale, v[editLocale] ?? ''));
            }}
          />
        </div>
      )}
    </section>
  );
}
