import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { itemValue } from '@core/model/item-value';
import { moveItem, removeItem, setItemValue, setItemVisible } from '@core/model/operations';
import type { Section, SectionItem } from '@core/model/schema';
import { fieldDomId, useProjectStore } from '../store/project-store';
import { FieldEditor } from './fields/FieldEditor';
import { itemSummary } from './item-summary';
import { confirmAction } from '../feedback/feedback-store';
import { notifyUndoable } from '../feedback/undo-notice';

interface Props {
  section: Section;
  item: SectionItem;
  index: number;
  count: number;
}

export function ItemCard({ section, item, index, count }: Props) {
  const { t } = useTranslation();
  const apply = useProjectStore((s) => s.apply);
  const editLocale = useProjectStore((s) => s.editLocale);
  const locales = useProjectStore((s) => s.document?.locales);
  const focus = useProjectStore((s) => s.focus);
  const [open, setOpen] = useState(false);
  const [lastFocusNonce, setLastFocusNonce] = useState<number | null>(null);

  // Open the card when the translations panel targets one of its fields.
  if (focus && focus.nonce !== lastFocusNonce && focus.itemId === item.id && focus.sectionId === section.id) {
    setLastFocusNonce(focus.nonce);
    setOpen(true);
  }

  if (!locales) return null;
  const ctx = { editLocale, defaultLocale: locales.default };
  const summary = itemSummary(section, item, editLocale, locales.default) || t('editor.untitled');
  const visibleId = `${section.id}__${item.id}__visible`;

  return (
    <div className={`item-card${item.visible ? '' : ' item-card--hidden'}`} data-testid={`item-${item.id}`}>
      <details
        open={open}
        onToggle={(e) => {
          setOpen(e.currentTarget.open);
        }}
      >
        <summary className="item-card__summary">
          <span className="item-card__title">{summary}</span>
          {!item.visible && <span className="badge">{t('editor.hiddenBadge')}</span>}
        </summary>
        <div className="item-card__body">
          <div className="item-card__toolbar">
            <label className="checkbox" htmlFor={visibleId}>
              <input
                id={visibleId}
                type="checkbox"
                checked={item.visible}
                onChange={(e) => {
                  apply((d) => setItemVisible(d, section.id, item.id, e.target.checked));
                }}
              />
              {t('editor.itemVisible')}
            </label>
            <span className="spacer" />
            <button
              type="button"
              className="button button--small"
              disabled={index === 0}
              onClick={() => {
                apply((d) => moveItem(d, section.id, item.id, -1));
              }}
            >
              ↑ {t('editor.moveUp')}
            </button>
            <button
              type="button"
              className="button button--small"
              disabled={index === count - 1}
              onClick={() => {
                apply((d) => moveItem(d, section.id, item.id, 1));
              }}
            >
              ↓ {t('editor.moveDown')}
            </button>
            <button
              type="button"
              className="button button--small button--danger"
              data-testid="item-remove"
              onClick={() => {
                void (async () => {
                  const ok = await confirmAction({
                    title: t('confirm.removeItem.title', { name: summary }),
                    body: t('confirm.removeItem.body'),
                    confirmLabel: t('confirm.delete'),
                    tone: 'danger',
                  });
                  if (!ok) return;
                  // Its own undo step, so the notice's Undo brings back exactly this item.
                  apply((d) => removeItem(d, section.id, item.id), { checkpoint: true });
                  notifyUndoable(t('done.removed', { name: summary }), t('done.undo'));
                })();
              }}
            >
              {t('editor.removeItem')}
            </button>
          </div>
          {section.fields.map((field) => (
            <FieldEditor
              key={field.id}
              field={field}
              value={itemValue(item, field.id)}
              domId={fieldDomId({ sectionId: section.id, itemId: item.id, fieldId: field.id })}
              ctx={ctx}
              locales={locales.available}
              onChange={(value) => {
                apply((d) => setItemValue(d, section.id, item.id, field.id, value));
              }}
            />
          ))}
        </div>
      </details>
    </div>
  );
}
