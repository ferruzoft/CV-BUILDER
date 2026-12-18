/**
 * Low-level inputs for each field type. They receive and emit VALUES in the stored shape
 * (see src/core/model/field-values.ts) and keep a local draft only while the text typed
 * is not yet a valid value (dates, tags).
 */
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isPartialDate, rangeFromDraft, type DateRange, type RangeDraft } from '@core/dates/partial-date';
import { withText, type LocalizedList, type LocalizedText } from '@core/i18n/locales';
import { normalizeRating, starParts } from '@core/rating/rating';
import { omitKey } from '@core/util/object';
import { TranslationHint } from './TranslationHint';

export interface LocaleContext {
  editLocale: string;
  defaultLocale: string;
}

// ---------------------------------------------------------------- text

export function TextInput(props: {
  id: string;
  value: string;
  multiline?: boolean;
  required?: boolean;
  type?: 'text' | 'url' | 'email' | 'tel';
  describedBy?: string;
  onChange(value: string): void;
}) {
  const common = {
    id: props.id,
    value: props.value,
    required: props.required,
    'aria-describedby': props.describedBy,
  };
  return props.multiline ? (
    <textarea
      {...common}
      rows={4}
      onChange={(e) => {
        props.onChange(e.target.value);
      }}
    />
  ) : (
    <input
      {...common}
      type={props.type ?? 'text'}
      onChange={(e) => {
        props.onChange(e.target.value);
      }}
    />
  );
}

export function LocalizedTextInput(props: {
  id: string;
  value: LocalizedText | undefined;
  ctx: LocaleContext;
  missing: readonly string[];
  multiline?: boolean;
  required?: boolean;
  onChange(value: LocalizedText): void;
}) {
  const hintId = `${props.id}__hint`;
  return (
    <>
      <TextInput
        id={props.id}
        value={props.value?.[props.ctx.editLocale] ?? ''}
        multiline={props.multiline ?? false}
        required={props.required ?? false}
        describedBy={hintId}
        onChange={(text) => {
          props.onChange(withText(props.value, props.ctx.editLocale, text));
        }}
      />
      <div id={hintId}>
        <TranslationHint
          reference={props.value?.[props.ctx.defaultLocale]}
          referenceLocale={props.ctx.defaultLocale}
          editLocale={props.ctx.editLocale}
          missing={props.missing}
        />
      </div>
    </>
  );
}

// ---------------------------------------------------------------- dates

export function DateInput(props: {
  id: string;
  value: string | null | undefined;
  disabled?: boolean;
  onChange(value: string | null): void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(props.value ?? '');
  // Re-sync the draft when the stored value changes from outside (React's "adjust state on prop change").
  const [synced, setSynced] = useState(props.value);
  if (synced !== props.value) {
    setSynced(props.value);
    setDraft(props.value ?? '');
  }
  const invalid = draft !== '' && !isPartialDate(draft);
  const errorId = `${props.id}__error`;
  return (
    <>
      <input
        id={props.id}
        className="input--date"
        value={draft}
        disabled={props.disabled}
        placeholder={t('editor.datePlaceholder')}
        inputMode="numeric"
        aria-invalid={invalid}
        aria-describedby={invalid ? errorId : undefined}
        onChange={(e) => {
          const next = e.target.value.trim();
          setDraft(next);
          if (next === '') props.onChange(null);
          else if (isPartialDate(next)) props.onChange(next);
        }}
      />
      {invalid && (
        <span id={errorId} className="field-error" role="alert">
          {t('editor.invalidDate')}
        </span>
      )}
    </>
  );
}

function draftFrom(value: DateRange | undefined): RangeDraft {
  return { start: value?.start ?? null, end: value?.end ?? null, current: value?.end === null };
}

/** `undefined` = not set; `end: null` = current. Keeps a local draft until the range is complete. */
export function DateRangeInput(props: {
  id: string;
  value: DateRange | undefined;
  onChange(value: DateRange | undefined): void;
}) {
  const { t } = useTranslation();
  const startId = `${props.id}__start`;
  const endId = `${props.id}__end`;
  const currentId = `${props.id}__current`;
  const [draft, setDraft] = useState<RangeDraft>(() => draftFrom(props.value));
  const [synced, setSynced] = useState(props.value);
  if (synced !== props.value) {
    setSynced(props.value);
    setDraft(draftFrom(props.value));
  }

  const update = (patch: Partial<RangeDraft>) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    const value = rangeFromDraft(next);
    if (value !== 'incomplete') props.onChange(value);
  };
  const incomplete = rangeFromDraft(draft) === 'incomplete';

  return (
    <div className="date-range" id={props.id} role="group">
      <label htmlFor={startId}>{t('editor.start')}</label>
      <DateInput
        id={startId}
        value={draft.start}
        onChange={(v) => {
          update({ start: v });
        }}
      />
      <label htmlFor={endId}>{t('editor.end')}</label>
      <DateInput
        id={endId}
        value={draft.current ? null : draft.end}
        disabled={draft.current}
        onChange={(v) => {
          update({ end: v });
        }}
      />
      <label className="checkbox" htmlFor={currentId}>
        <input
          id={currentId}
          type="checkbox"
          checked={draft.current}
          onChange={(e) => {
            update({ current: e.target.checked, ...(e.target.checked ? {} : { end: null }) });
          }}
        />
        {t('editor.current')}
      </label>
      {incomplete && <span className="field-error">{t('editor.rangeIncomplete')}</span>}
    </div>
  );
}

// ---------------------------------------------------------------- rating

export function Stars({ value, max }: { value: number; max: number }) {
  const parts = starParts(value, max);
  return (
    <span className="stars" aria-hidden="true">
      {'★'.repeat(parts.full)}
      {parts.half ? (
        <span className="stars__half">
          <span className="stars__half-fill">★</span>★
        </span>
      ) : null}
      <span className="stars__empty">{'★'.repeat(parts.empty)}</span>
    </span>
  );
}

export function RatingInput(props: {
  id: string;
  value: number | undefined;
  max: number;
  onChange(v: number): void;
}) {
  const { t } = useTranslation();
  const value = props.value ?? 0;
  const text = t('editor.ratingValue', { value, max: props.max });
  return (
    <div className="rating-input">
      <input
        id={props.id}
        type="range"
        min={0}
        max={props.max}
        step={0.5}
        value={value}
        aria-valuetext={text}
        onChange={(e) => {
          props.onChange(normalizeRating(Number(e.target.value), props.max));
        }}
      />
      <Stars value={value} max={props.max} />
      <output htmlFor={props.id}>{text}</output>
    </div>
  );
}

// ---------------------------------------------------------------- lists (bullets)

export function ListInput(props: {
  id: string;
  translatable: boolean;
  value: unknown[] | undefined;
  ctx: LocaleContext;
  onChange(value: unknown[]): void;
}) {
  const { t } = useTranslation();
  const entries = props.value ?? [];
  const textOf = (entry: unknown, locale: string): string =>
    props.translatable
      ? ((entry as LocalizedText | undefined)?.[locale] ?? '')
      : typeof entry === 'string'
        ? entry
        : '';
  const update = (index: number, text: string) => {
    const next = [...entries];
    next[index] = props.translatable
      ? withText(entries[index] as LocalizedText, props.ctx.editLocale, text)
      : text;
    props.onChange(next);
  };
  return (
    <div className="list-input" id={props.id} role="group">
      <ol>
        {entries.map((entry, index) => {
          const inputId = `${props.id}__${index}`;
          const reference = props.translatable ? textOf(entry, props.ctx.defaultLocale) : undefined;
          const missing =
            props.translatable && textOf(entry, props.ctx.editLocale).trim() === '' && reference
              ? [props.ctx.editLocale]
              : [];
          return (
            <li key={index}>
              <label className="visually-hidden" htmlFor={inputId}>
                {t('editor.bulletN', { n: index + 1 })}
              </label>
              <div className="list-input__row">
                <textarea
                  id={inputId}
                  rows={2}
                  value={textOf(entry, props.ctx.editLocale)}
                  onChange={(e) => {
                    update(index, e.target.value);
                  }}
                />
                <button
                  type="button"
                  className="button button--icon"
                  aria-label={t('editor.removeBullet', { n: index + 1 })}
                  onClick={() => {
                    props.onChange(entries.filter((_, i) => i !== index));
                  }}
                >
                  ✕
                </button>
              </div>
              {props.translatable && (
                <TranslationHint
                  reference={reference}
                  referenceLocale={props.ctx.defaultLocale}
                  editLocale={props.ctx.editLocale}
                  missing={missing}
                />
              )}
            </li>
          );
        })}
      </ol>
      <button
        type="button"
        className="button button--small"
        onClick={() => {
          props.onChange([...entries, props.translatable ? {} : '']);
        }}
      >
        + {t('editor.addBullet')}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- tags

function splitTags(text: string): string[] {
  return text
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s !== '');
}

export function TagsInput(props: {
  id: string;
  translatable: boolean;
  value: string[] | LocalizedList | undefined;
  ctx: LocaleContext;
  onChange(value: string[] | LocalizedList): void;
}) {
  const { t } = useTranslation();
  const hintId = useId();
  const current: string[] = props.translatable
    ? ((props.value as LocalizedList | undefined)?.[props.ctx.editLocale] ?? [])
    : ((props.value as string[] | undefined) ?? []);
  const joined = current.join(', ');
  const [draft, setDraft] = useState(joined);
  const [synced, setSynced] = useState(joined);
  if (synced !== joined) {
    setSynced(joined);
    setDraft(joined);
  }
  const commit = () => {
    const tags = splitTags(draft);
    if (tags.join(', ') === joined) return;
    if (props.translatable) {
      const previous = (props.value as LocalizedList | undefined) ?? {};
      props.onChange(
        tags.length === 0
          ? omitKey(previous, props.ctx.editLocale)
          : { ...previous, [props.ctx.editLocale]: tags },
      );
    } else {
      props.onChange(tags);
    }
  };
  return (
    <>
      <input
        id={props.id}
        value={draft}
        aria-describedby={hintId}
        onChange={(e) => {
          setDraft(e.target.value);
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit();
        }}
      />
      <span id={hintId} className="field-help">
        {t('editor.tagsHint')}
      </span>
    </>
  );
}
