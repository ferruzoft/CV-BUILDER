import { useTranslation } from 'react-i18next';
import type { DateRange } from '@core/dates/partial-date';
import { missingLocalesForValue } from '@core/i18n/translation-status';
import type { LocalizedList, LocalizedText } from '@core/i18n/locales';
import { fittingValue } from '@core/model/field-values';
import type { FieldDefinition } from '@core/model/schema';
import { DEFAULT_RATING_MAX } from '@core/rating/rating';
import { useLabel } from '../useLabel';
import {
  DateInput,
  DateRangeInput,
  ListInput,
  LocalizedTextInput,
  RatingInput,
  TagsInput,
  TextInput,
  type LocaleContext,
} from './inputs';

interface Props {
  field: FieldDefinition;
  value: unknown;
  domId: string;
  ctx: LocaleContext;
  locales: readonly string[];
  onChange: (value: unknown) => void;
}

/** Group-like inputs (with their own inner labels) use a fieldset/legend instead of <label for>. */
const GROUP_TYPES = new Set<FieldDefinition['type']>(['dateRange', 'list']);

export function FieldEditor({ field, value: stored, domId, ctx, locales, onChange }: Props) {
  const value = fittingValue(field, stored);
  const { t } = useTranslation();
  const label = useLabel();
  const missing =
    field.translatable && field.type !== 'list' ? missingLocalesForValue(field, value, locales) : [];

  const labelContent = (
    <>
      {label(field.label)}
      {field.required && <span className="field-required"> ({t('editor.required')})</span>}
      {!field.visible && <span className="badge"> {t('editor.hiddenBadge')}</span>}
    </>
  );

  const input = renderInput();

  if (GROUP_TYPES.has(field.type)) {
    return (
      <fieldset className="field" data-field-id={field.id}>
        <legend className="field-label">{labelContent}</legend>
        {input}
      </fieldset>
    );
  }
  return (
    <div className="field" data-field-id={field.id}>
      <label className="field-label" htmlFor={domId}>
        {labelContent}
      </label>
      {input}
    </div>
  );

  function renderInput() {
    switch (field.type) {
      case 'text':
      case 'longText': {
        const multiline = field.type === 'longText';
        if (field.translatable) {
          return (
            <LocalizedTextInput
              id={domId}
              value={value as LocalizedText | undefined}
              ctx={ctx}
              missing={missing}
              multiline={multiline}
              required={field.required}
              onChange={onChange}
            />
          );
        }
        return (
          <TextInput
            id={domId}
            value={typeof value === 'string' ? value : ''}
            multiline={multiline}
            required={field.required}
            onChange={(v) => {
              onChange(v === '' ? undefined : v);
            }}
          />
        );
      }
      case 'url':
        return (
          <TextInput
            id={domId}
            type="url"
            value={typeof value === 'string' ? value : ''}
            onChange={(v) => {
              onChange(v === '' ? undefined : v);
            }}
          />
        );
      case 'number':
        return (
          <input
            id={domId}
            type="number"
            value={typeof value === 'number' ? value : ''}
            onChange={(e) => {
              onChange(e.target.value === '' ? undefined : Number(e.target.value));
            }}
          />
        );
      case 'date':
        return (
          <DateInput
            id={domId}
            value={typeof value === 'string' ? value : null}
            onChange={(v) => {
              onChange(v ?? undefined);
            }}
          />
        );
      case 'dateRange':
        return <DateRangeInput id={domId} value={value as DateRange | undefined} onChange={onChange} />;
      case 'rating':
        return (
          <RatingInput
            id={domId}
            value={typeof value === 'number' ? value : undefined}
            max={field.max ?? DEFAULT_RATING_MAX}
            onChange={onChange}
          />
        );
      case 'list':
        return (
          <ListInput
            id={domId}
            translatable={field.translatable}
            value={Array.isArray(value) ? value : undefined}
            ctx={ctx}
            onChange={onChange}
          />
        );
      case 'tags':
        return (
          <TagsInput
            id={domId}
            translatable={field.translatable}
            value={value as string[] | LocalizedList | undefined}
            ctx={ctx}
            onChange={onChange}
          />
        );
      case 'select':
        return (
          <select
            id={domId}
            value={typeof value === 'string' ? value : ''}
            onChange={(e) => {
              onChange(e.target.value === '' ? undefined : e.target.value);
            }}
          >
            <option value="">{t('editor.noOption')}</option>
            {(field.options ?? []).map((o) => (
              <option key={o.id} value={o.id}>
                {label(o.label)}
              </option>
            ))}
          </select>
        );
    }
  }
}
