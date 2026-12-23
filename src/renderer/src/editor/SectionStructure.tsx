import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import {
  FIELD_ROLES,
  FIELD_TYPES,
  SECTION_TYPES,
  TRANSLATABLE_FIELD_TYPES,
  type CvDocument,
  type FieldDefinition,
  type FieldRole,
  type FieldType,
  type Section,
  type SectionType,
} from '@core/model/schema';
import {
  addField,
  changeFieldType,
  changeSectionType,
  duplicateField,
  duplicateSection,
  moveFieldTo,
  newOptionId,
  planFieldTranslatable,
  planFieldTypeChange,
  planRemoveField,
  planRemoveSection,
  planSectionTypeChange,
  removeField,
  removeSection,
  setFieldTranslatable,
  updateField,
  type FieldChangeImpact,
  type SectionRemovalImpact,
  type SectionTypeChangeImpact,
} from '@core/model/structure';
import { useProjectStore } from '../store/project-store';
import { DragHandle, SortableList } from './SortableList';
import { useLabel } from './useLabel';
import { confirmAction } from '../feedback/feedback-store';
import { notifyUndoable } from '../feedback/undo-notice';

type Pending =
  | { kind: 'sectionType'; type: SectionType; impact: SectionTypeChangeImpact }
  | { kind: 'removeSection'; impact: SectionRemovalImpact }
  | { kind: 'fieldType'; fieldId: string; type: FieldType; impact: FieldChangeImpact }
  | { kind: 'translatable'; fieldId: string; value: boolean; impact: FieldChangeImpact }
  | { kind: 'removeField'; fieldId: string; itemsWithValue: number };

/** Structure changes are separate undo steps. */
const change = (op: (doc: CvDocument) => CvDocument) => {
  useProjectStore.getState().apply(op, { checkpoint: true });
};

/**
 * The structure of a section, editable: its type, and its fields (name, type, translation, required,
 * visible, role, options, order). Changes that touch data show what they would affect first; every
 * change can be undone, and conversions that are not exact keep the original values in a hidden field.
 */
export function SectionStructure({ section }: { section: Section }) {
  const { t } = useTranslation();
  const ids = useId();
  const label = useLabel();
  const editLocale = useProjectStore((s) => s.editLocale);
  const doc = useProjectStore((s) => s.document);
  const [pending, setPending] = useState<Pending | null>(null);
  const [newField, setNewField] = useState<{ label: string; type: FieldType }>({ label: '', type: 'text' });
  if (!doc) return null;
  const fieldName = (id: string) => {
    const f = section.fields.find((x) => x.id === id);
    return f ? label(f.label) || f.id : id;
  };

  const run = (pending: Pending) => {
    switch (pending.kind) {
      case 'sectionType':
        change((d) => changeSectionType(d, section.id, pending.type));
        break;
      case 'removeSection':
        change((d) => removeSection(d, section.id));
        useProjectStore.getState().select({ kind: 'profile' });
        break;
      case 'fieldType':
        change((d) => changeFieldType(d, section.id, pending.fieldId, pending.type).doc);
        break;
      case 'translatable':
        change((d) => setFieldTranslatable(d, section.id, pending.fieldId, pending.value).doc);
        break;
      case 'removeField':
        change((d) => removeField(d, section.id, pending.fieldId));
        break;
    }
  };
  const confirm = () => {
    if (!pending) return;
    run(pending);
    setPending(null);
  };
  /**
   * Deleting a section or a field asks in the window's dialog, with the same impact lines, then says it is done with
   * an Undo (ADR 0036). Type changes keep the panel below: they delete nothing and show more detail.
   */
  const ask = (next: Pending) => {
    if (next.kind !== 'removeSection' && next.kind !== 'removeField') {
      setPending(next);
      return;
    }
    setPending(null);
    const name = next.kind === 'removeSection' ? label(section.title) || section.id : fieldName(next.fieldId);
    void (async () => {
      const ok = await confirmAction({
        title: t(
          next.kind === 'removeSection' ? 'confirm.removeSection.title' : 'confirm.removeField.title',
          {
            name,
          },
        ),
        body: impactLines(next, t, fieldName).lines.join(' '),
        confirmLabel: t('confirm.delete'),
        tone: 'danger',
      });
      if (!ok) return;
      run(next);
      notifyUndoable(t('done.removed', { name }), t('done.undo'));
    })();
  };

  return (
    <details className="card section-structure" data-testid="section-structure">
      <summary>
        <strong>{t('structure.title')}</strong> <span className="muted">{t('structure.summary')}</span>
      </summary>

      <div className="field-row">
        <label className="field" htmlFor={`${ids}-type`}>
          <span className="field-label">{t('structure.sectionType')}</span>
          <select
            id={`${ids}-type`}
            data-testid="section-type"
            value={pending?.kind === 'sectionType' ? pending.type : section.type}
            onChange={(e) => {
              const type = e.target.value as SectionType;
              setPending(
                type === section.type
                  ? null
                  : { kind: 'sectionType', type, impact: planSectionTypeChange(doc, section.id, type) },
              );
            }}
          >
            {SECTION_TYPES.map((st) => (
              <option key={st} value={st}>
                {t(`editor.sectionType.${st}`)}
              </option>
            ))}
          </select>
        </label>
        <div className="field">
          <span className="field-label">{t('structure.sectionActions')}</span>
          <div className="button-row">
            <button
              type="button"
              className="button button--small"
              data-testid="section-duplicate"
              onClick={() => {
                let created = '';
                change((d) => {
                  const r = duplicateSection(d, section.id);
                  created = r?.sectionId ?? '';
                  return r?.doc ?? d;
                });
                if (created) useProjectStore.getState().select({ kind: 'section', sectionId: created });
              }}
            >
              {t('structure.duplicate')}
            </button>
            <button
              type="button"
              className="button button--small button--danger"
              data-testid="section-remove"
              onClick={() => {
                ask({ kind: 'removeSection', impact: planRemoveSection(doc, section.id) });
              }}
            >
              {t('structure.removeSection')}
            </button>
          </div>
        </div>
      </div>

      {pending && (
        <ImpactPanel
          pending={pending}
          fieldName={fieldName}
          onConfirm={confirm}
          onCancel={() => {
            setPending(null);
          }}
        />
      )}

      <h3>{t('structure.fields')}</h3>
      <SortableList
        items={section.fields}
        className="field-defs"
        rowClassName={(f) => `field-def${f.visible ? '' : ' field-def--hidden'}`}
        rowTestId={(f) => `field-row-${f.id}`}
        onMove={(id, to) => {
          change((d) => moveFieldTo(d, section.id, id, to));
        }}
      >
        {(field, handle) => (
          <FieldRow
            section={section}
            field={field}
            handle={handle}
            editLocale={editLocale}
            onPending={(p) => {
              ask(p(doc));
            }}
          />
        )}
      </SortableList>

      <form
        className="field-add"
        aria-label={t('structure.addField')}
        onSubmit={(e) => {
          e.preventDefault();
          const name = newField.label.trim();
          if (name === '') return;
          change((d) => addField(d, section.id, newField.type, { [editLocale]: name }).doc);
          setNewField({ label: '', type: newField.type });
        }}
      >
        <input
          aria-label={t('structure.fieldName')}
          placeholder={t('structure.fieldName')}
          data-testid="field-add-name"
          value={newField.label}
          maxLength={60}
          onChange={(e) => {
            setNewField({ ...newField, label: e.target.value });
          }}
        />
        <select
          aria-label={t('structure.fieldType')}
          data-testid="field-add-type"
          value={newField.type}
          onChange={(e) => {
            setNewField({ ...newField, type: e.target.value as FieldType });
          }}
        >
          {FIELD_TYPES.map((ft) => (
            <option key={ft} value={ft}>
              {t(`structure.type.${ft}`)}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="button button--small"
          data-testid="field-add"
          disabled={newField.label.trim() === ''}
        >
          + {t('structure.addField')}
        </button>
      </form>
      <p className="field-help">{t('structure.undoHint')}</p>
    </details>
  );
}

function FieldRow(props: {
  section: Section;
  field: FieldDefinition;
  handle: Record<string, unknown>;
  editLocale: string;
  onPending: (make: (doc: CvDocument) => Pending) => void;
}) {
  const { t } = useTranslation();
  const label = useLabel();
  const apply = useProjectStore((s) => s.apply);
  const { section, field, editLocale } = props;
  const name = label(field.label) || field.id;
  const canTranslate = TRANSLATABLE_FIELD_TYPES.includes(field.type);
  const update = (patch: Parameters<typeof updateField>[3], checkpoint = true) => {
    apply((d) => updateField(d, section.id, field.id, patch), { checkpoint });
  };
  return (
    <div className="field-def__body">
      <div className="field-def__main">
        <DragHandle handle={props.handle} label={t('structure.dragField', { name })} />
        <input
          className="field-def__label"
          aria-label={t('structure.fieldNameIn', { locale: editLocale })}
          data-testid={`field-label-${field.id}`}
          value={field.label[editLocale] ?? ''}
          placeholder={name}
          maxLength={60}
          onChange={(e) => {
            update({ label: { ...field.label, [editLocale]: e.target.value } }, false);
          }}
        />
        <select
          aria-label={t('structure.fieldTypeOf', { name })}
          data-testid={`field-type-${field.id}`}
          value={field.type}
          onChange={(e) => {
            const type = e.target.value as FieldType;
            props.onPending((doc) => ({
              kind: 'fieldType',
              fieldId: field.id,
              type,
              impact: planFieldTypeChange(doc, section.id, field.id, type),
            }));
          }}
        >
          {FIELD_TYPES.map((ft) => (
            <option key={ft} value={ft}>
              {t(`structure.type.${ft}`)}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="button button--small"
          data-testid={`field-duplicate-${field.id}`}
          aria-label={t('structure.duplicateField', { name })}
          onClick={() => {
            apply((d) => duplicateField(d, section.id, field.id).doc, { checkpoint: true });
          }}
        >
          {t('structure.duplicate')}
        </button>
        <button
          type="button"
          className="button button--small button--danger"
          data-testid={`field-remove-${field.id}`}
          aria-label={t('structure.removeField', { name })}
          disabled={section.fields.length <= 1}
          onClick={() => {
            props.onPending((doc) => ({
              kind: 'removeField',
              fieldId: field.id,
              itemsWithValue: planRemoveField(doc, section.id, field.id).itemsWithValue,
            }));
          }}
        >
          {t('structure.remove')}
        </button>
      </div>
      <div className="field-def__options">
        <label className="checkbox">
          <input
            type="checkbox"
            data-testid={`field-translatable-${field.id}`}
            checked={field.translatable}
            disabled={!canTranslate}
            onChange={(e) => {
              const value = e.target.checked;
              props.onPending((doc) => ({
                kind: 'translatable',
                fieldId: field.id,
                value,
                impact: planFieldTranslatable(doc, section.id, field.id, value),
              }));
            }}
          />
          {t('structure.translatable')}
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            data-testid={`field-required-${field.id}`}
            checked={field.required}
            onChange={(e) => {
              update({ required: e.target.checked });
            }}
          />
          {t('structure.required')}
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            data-testid={`field-visible-${field.id}`}
            checked={field.visible}
            onChange={(e) => {
              update({ visible: e.target.checked });
            }}
          />
          {t('structure.visible')}
        </label>
        <label className="inline-field">
          <span>{t('structure.role')}</span>
          <select
            data-testid={`field-role-${field.id}`}
            value={field.role ?? ''}
            onChange={(e) => {
              const role = e.target.value as FieldRole | '';
              update(role === '' ? { role: undefined } : { role });
            }}
          >
            <option value="">{t('structure.noRole')}</option>
            {FIELD_ROLES.map((r) => (
              <option key={r} value={r}>
                {t(`structure.roles.${r}`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {field.type === 'select' && <SelectOptions section={section} field={field} editLocale={editLocale} />}
    </div>
  );
}

function SelectOptions({
  section,
  field,
  editLocale,
}: {
  section: Section;
  field: FieldDefinition;
  editLocale: string;
}) {
  const { t } = useTranslation();
  const apply = useProjectStore((s) => s.apply);
  const options = field.options ?? [];
  const used = new Set(section.items.map((i) => i.values[field.id]).filter((v) => typeof v === 'string'));
  const set = (next: NonNullable<FieldDefinition['options']>, checkpoint: boolean) => {
    apply((d) => updateField(d, section.id, field.id, { options: next }), { checkpoint });
  };
  return (
    <fieldset className="select-options">
      <legend className="field-label">{t('structure.options')}</legend>
      {options.map((o, i) => (
        <div key={o.id} className="select-options__row">
          <input
            aria-label={t('structure.optionIn', { n: i + 1, locale: editLocale })}
            data-testid={`option-${field.id}-${o.id}`}
            value={o.label[editLocale] ?? ''}
            placeholder={Object.values(o.label)[0] ?? ''}
            onChange={(e) => {
              set(
                options.map((x) =>
                  x.id === o.id ? { ...x, label: { ...x.label, [editLocale]: e.target.value } } : x,
                ),
                false,
              );
            }}
          />
          <button
            type="button"
            className="button button--small"
            disabled={options.length <= 1 || used.has(o.id)}
            title={used.has(o.id) ? t('structure.optionInUse') : undefined}
            onClick={() => {
              set(
                options.filter((x) => x.id !== o.id),
                true,
              );
            }}
          >
            {t('structure.remove')}
          </button>
        </div>
      ))}
      <button
        type="button"
        className="button button--small"
        onClick={() => {
          set(
            [...options, { id: newOptionId(field), label: { [editLocale]: t('structure.newOption') } }],
            true,
          );
        }}
      >
        + {t('structure.addOption')}
      </button>
    </fieldset>
  );
}

/** What a pending structure change would do, as sentences; `danger` when it deletes something. */
function impactLines(
  p: Pending,
  t: TFunction,
  fieldName: (id: string) => string,
): { lines: string[]; danger: boolean } {
  const props = { fieldName };
  let lines: string[];
  let danger = false;
  switch (p.kind) {
    case 'sectionType':
      lines = [
        t('structure.impact.sectionType', { type: t(`editor.sectionType.${p.type}`), items: p.impact.items }),
        ...(p.impact.addedFields.length
          ? [t('structure.impact.added', { list: p.impact.addedFields.join(', ') })]
          : []),
        ...(p.impact.notShown.length
          ? [t('structure.impact.notShown', { list: p.impact.notShown.join(', ') })]
          : []),
        t('structure.impact.noLoss'),
      ];
      break;
    case 'removeSection':
      danger = true;
      lines = [
        t('structure.impact.removeSection', { items: p.impact.items }),
        ...(p.impact.variants.length
          ? [t('structure.impact.variants', { list: p.impact.variants.join(', ') })]
          : []),
        t('structure.impact.canUndo'),
      ];
      break;
    case 'removeField':
      danger = true;
      lines = [
        t('structure.impact.removeField', { name: props.fieldName(p.fieldId), items: p.itemsWithValue }),
        t('structure.impact.canUndo'),
      ];
      break;
    case 'fieldType':
    case 'translatable': {
      const i = p.impact;
      lines = [
        p.kind === 'fieldType'
          ? t('structure.impact.fieldType', {
              name: props.fieldName(p.fieldId),
              type: t(`structure.type.${p.type}`),
            })
          : t(p.value ? 'structure.impact.makeTranslatable' : 'structure.impact.makeSingle', {
              name: props.fieldName(p.fieldId),
            }),
        t('structure.impact.values', { withValue: i.withValue, exact: i.withValue - i.inexact.length }),
        ...(i.inexact.length
          ? [
              t('structure.impact.inexact', {
                count: i.inexact.length,
                examples: i.inexact
                  .slice(0, 3)
                  .map((x) => `«${x.before}»`)
                  .join(', '),
              }),
              t('structure.impact.keepsOriginal', { name: `${props.fieldName(p.fieldId)} (original)` }),
            ]
          : [t('structure.impact.allExact')]),
      ];
      break;
    }
  }
  return { lines, danger };
}

function ImpactPanel(props: {
  pending: Pending;
  fieldName: (id: string) => string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const { lines, danger } = impactLines(props.pending, t, props.fieldName);
  return (
    <div
      className={`notice impact${danger ? ' impact--danger' : ''}`}
      role="alertdialog"
      aria-labelledby="impact-title"
      data-testid="structure-impact"
    >
      <p id="impact-title">
        <strong>{t('structure.impact.title')}</strong>
      </p>
      <ul>
        {lines.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
      <div className="button-row">
        <button
          type="button"
          className={`button button--small ${danger ? 'button--danger' : 'button--primary'}`}
          data-testid="structure-confirm"
          onClick={props.onConfirm}
        >
          {t('structure.confirm')}
        </button>
        <button
          type="button"
          className="button button--small"
          data-testid="structure-cancel"
          onClick={props.onCancel}
        >
          {t('structure.cancel')}
        </button>
      </div>
    </div>
  );
}
