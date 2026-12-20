import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ExportFormat } from '@core/export/formats';
import { cleanKeywords } from '@core/export/pdf-metadata';
import {
  METADATA_PLACEHOLDERS,
  metadataWarnings,
  proposeMetadata,
  type MetadataWarning,
} from '@core/metadata/propose';
import type { CustomProperty, CvDocument, MetadataFormat, Variant } from '@core/model/schema';
import type { ResolvedMetadata } from '@core/resolver/types';
import {
  addVariantProperty,
  editVariantProperties,
  resetVariantProperties,
  setVariantAuthor,
  setVariantKeywords,
  setVariantMetadataText,
  setVariantOmitGenerator,
  updateVariant,
  type MetadataTextField,
} from '@core/variants/operations';
import { withoutKey } from '@core/util/object';
import { useProjectStore } from '../store/project-store';
import { HelpTip } from '../help/HelpTip';

interface Props {
  doc: CvDocument;
  /** The stored variant (its own language may differ from `locale`). */
  variant: Variant;
  locale: string;
  format: ExportFormat;
  /** What will be written (variant values with placeholders expanded). */
  meta: ResolvedMetadata;
  fileName: string;
  pageSize: string;
  pageCount: number | null;
  /** Step number shown in the heading (the single-file tab numbers its steps). */
  step?: number;
  /** Collapsed, the panel shows only its heading and a status badge (ADR 0020). */
  open: boolean;
  onToggle: () => void;
}

const apply = (op: (doc: CvDocument) => CvDocument) => {
  useProjectStore.getState().apply(op);
};

function Warnings({ list, field }: { list: MetadataWarning[]; field: string }) {
  const { t } = useTranslation();
  return (
    <>
      {list
        .filter((w) => w.field === field)
        .map((w) => (
          <span key={w.kind} className="badge badge--warning" data-testid={`meta-warning-${field}`}>
            {t(`export.metaWarning.${w.kind}`, { limit: w.limit ?? 0 })}
          </span>
        ))}
    </>
  );
}

/**
 * "File metadata": what will be written into the file, per format and language, editable here.
 * Edits are stored in the variant for this language; an empty field uses the automatic proposal
 * (shown as the placeholder), and "Reset" goes back to it.
 */
export function MetadataPanel({
  doc,
  variant,
  locale,
  format,
  meta,
  fileName,
  pageSize,
  pageCount,
  step,
  open,
  onToggle,
}: Props) {
  const { t } = useTranslation();
  const ids = useId();
  const proposal = proposeMetadata(doc, locale);
  const own = variant.metadata ?? {};
  const warnings = metadataWarnings(meta);
  const writesProperties = format === 'pdf' || format === 'docx';
  const isDocx = format === 'docx';
  // Remounts the keywords field (which keeps its own text while typing) after "Reset all".
  const [resets, setResets] = useState(0);

  const textField = (field: MetadataTextField, label: string, multiline = false) => {
    const value = own[field]?.[locale];
    const id = `${ids}-${field}`;
    const props = {
      id,
      'data-testid': `meta-${field}`,
      value: value ?? '',
      placeholder: proposal[field],
      onChange: (e: { target: { value: string } }) => {
        const v = e.target.value;
        apply((d) => setVariantMetadataText(d, variant.id, field, locale, v === '' ? undefined : v));
      },
    };
    return (
      <div className="field meta-field" key={field}>
        <label className="field-label" htmlFor={id}>
          {label}
        </label>
        <div className="meta-field__input">
          {multiline ? <textarea rows={3} {...props} /> : <input {...props} />}
          {value !== undefined && (
            <button
              type="button"
              className="button button--small"
              data-testid={`meta-reset-${field}`}
              onClick={() => {
                apply((d) => setVariantMetadataText(d, variant.id, field, locale, undefined));
              }}
            >
              {t('export.reset')}
            </button>
          )}
        </div>
        <p className="field-help meta-field__result">
          <span className="muted">{t('export.finalValue')}</span>{' '}
          <span data-testid={`meta-final-${field}`}>{meta[field]}</span>{' '}
          <Warnings list={warnings} field={field} />
        </p>
      </div>
    );
  };

  return (
    <section className="card" aria-labelledby={`${ids}-title`} data-testid="export-metadata" data-open={open}>
      <h2 id={`${ids}-title`} className="export-step__title">
        <button
          type="button"
          className="disclosure"
          aria-expanded={open}
          aria-controls={`${ids}-body`}
          data-testid="meta-toggle"
          onClick={onToggle}
        >
          {step !== undefined && <span className="export-step__number">{step}</span>}
          {t('export.metadataTitle')}
        </button>
        <HelpTip topic="metadata" term={t('export.metadataTitle')} />
        {warnings.length === 0 ? (
          <span className="badge badge--ok" data-testid="meta-status" data-warnings={0}>
            {t('export.metaReady')}
          </span>
        ) : (
          <span className="badge badge--warning" data-testid="meta-status" data-warnings={warnings.length}>
            {t('export.metaWarnings', { count: warnings.length })}
          </span>
        )}
      </h2>
      <div id={`${ids}-body`} hidden={!open}>
        <p className="muted">
          {t('export.metadataHint', { variant: variant.name, locale })}{' '}
          {t('export.placeholders', { list: METADATA_PLACEHOLDERS.map((p) => `{${p}}`).join(' ') })}
        </p>

        {!writesProperties && <p className="notice">{t('export.noPropertiesFormat')}</p>}

        {textField('title', t('export.meta.title'))}
        {textField('subject', t('export.meta.subject'))}
        <div className="field meta-field">
          <label className="field-label" htmlFor={`${ids}-author`}>
            {t('export.meta.author')}
          </label>
          <div className="meta-field__input">
            <input
              id={`${ids}-author`}
              data-testid="meta-author"
              value={own.author ?? ''}
              placeholder={proposal.author}
              onChange={(e) => {
                const v = e.target.value;
                apply((d) => setVariantAuthor(d, variant.id, v === '' ? undefined : v));
              }}
            />
          </div>
          <p className="field-help meta-field__result">
            <span className="muted">{t('export.finalValue')}</span>{' '}
            <span data-testid="meta-final-author">{meta.author}</span>{' '}
            <Warnings list={warnings} field="author" />
          </p>
        </div>
        <KeywordsField
          key={`${variant.id}|${locale}|${String(resets)}`}
          initial={own.keywords?.[locale]}
          proposal={proposal.keywords}
          final={cleanKeywords(meta.keywords).join(', ')}
          warnings={<Warnings list={warnings} field="keywords" />}
          onChange={(list) => {
            apply((d) => setVariantKeywords(d, variant.id, locale, list));
          }}
        />
        {textField('description', t('export.meta.description'), true)}
        {isDocx && textField('category', t('export.meta.category'))}

        <table className="meta-table" data-testid="export-meta-fixed">
          <tbody>
            <tr>
              <th scope="row">{t('export.meta.language')}</th>
              <td>{meta.language}</td>
            </tr>
            {format === 'pdf' && (
              <tr>
                <th scope="row">Creator / Producer</th>
                <td>{meta.generator || t('export.omitted')}</td>
              </tr>
            )}
            {isDocx && (
              <>
                <tr>
                  <th scope="row">{t('export.meta.lastModifiedBy')}</th>
                  <td>{meta.author}</td>
                </tr>
                <tr>
                  <th scope="row">{t('export.meta.creator')}</th>
                  <td>{meta.generator || t('export.omitted')}</td>
                </tr>
              </>
            )}
            {writesProperties && (
              <tr>
                <th scope="row">{t('export.meta.dates')}</th>
                <td>{t('export.atExportTime')}</td>
              </tr>
            )}
            <tr>
              <th scope="row">{t('export.fileName')}</th>
              <td>
                <code data-testid="export-filename">{fileName}</code>
              </td>
            </tr>
            <tr>
              <th scope="row">{t('export.pageSize')}</th>
              <td>{pageSize}</td>
            </tr>
            <tr>
              <th scope="row">{t('export.estimatedPages')}</th>
              <td data-testid="export-page-estimate">
                {(format === 'pdf' || isDocx) && pageCount !== null ? pageCount : '—'}
              </td>
            </tr>
          </tbody>
        </table>

        {writesProperties && (
          <CustomProperties
            doc={doc}
            variant={variant}
            locale={locale}
            format={format}
            props={own.customProperties ?? doc.metadata.customProperties}
            inherited={own.customProperties === undefined}
            warnings={warnings}
          />
        )}

        <fieldset className="field meta-privacy">
          <legend className="field-label">{t('export.privacy')}</legend>
          <label className="checkbox">
            <input
              type="checkbox"
              data-testid="meta-omit-generator"
              checked={own.omitGenerator ?? false}
              onChange={(e) => {
                const omit = e.target.checked;
                apply((d) => setVariantOmitGenerator(d, variant.id, omit));
              }}
            />
            <span>{t('export.omitGenerator')}</span>
          </label>
          <p className="field-help" data-testid="meta-privacy-notice">
            {t('export.privacyNotice', {
              author: meta.author || '—',
              props: meta.customProperties.map((p) => p.key).join(', ') || '—',
            })}
          </p>
        </fieldset>

        <div className="button-row">
          <button
            type="button"
            className="button"
            data-testid="meta-reset-all"
            disabled={variant.metadata === undefined}
            onClick={() => {
              apply((d) => updateVariant(d, variant.id, (v) => withoutKey(v, 'metadata')));
              setResets((n) => n + 1);
            }}
          >
            {t('export.resetAll')}
          </button>
        </div>
      </div>
    </section>
  );
}

function KeywordsField(props: {
  initial: string[] | undefined;
  proposal: string[];
  final: string;
  warnings: React.ReactNode;
  onChange: (list: string[] | undefined) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  // Local text so a trailing comma or space survives while typing.
  const [text, setText] = useState(props.initial?.join(', ') ?? '');
  return (
    <div className="field meta-field">
      <label className="field-label" htmlFor={id}>
        {t('export.meta.keywords')}
      </label>
      <div className="meta-field__input">
        <input
          id={id}
          data-testid="meta-keywords"
          value={text}
          placeholder={props.proposal.join(', ')}
          onChange={(e) => {
            setText(e.target.value);
            const list = e.target.value
              .split(',')
              .map((k) => k.trim())
              .filter((k) => k !== '');
            props.onChange(e.target.value.trim() === '' ? undefined : list);
          }}
        />
        {props.initial !== undefined && (
          <button
            type="button"
            className="button button--small"
            data-testid="meta-reset-keywords"
            onClick={() => {
              setText('');
              props.onChange(undefined);
            }}
          >
            {t('export.reset')}
          </button>
        )}
      </div>
      <p className="field-help meta-field__result">
        <span className="muted">{t('export.finalValue')}</span>{' '}
        <span data-testid="meta-final-keywords">{props.final}</span> {props.warnings}
      </p>
    </div>
  );
}

function CustomProperties(props: {
  doc: CvDocument;
  variant: Variant;
  locale: string;
  format: ExportFormat;
  props: CustomProperty[];
  inherited: boolean;
  warnings: MetadataWarning[];
}) {
  const { t } = useTranslation();
  const { variant, locale } = props;
  const edit = (update: (list: CustomProperty[]) => CustomProperty[]) => {
    apply((d) => editVariantProperties(d, variant.id, update));
  };
  const valueOf = (p: CustomProperty) => (typeof p.value === 'string' ? p.value : (p.value[locale] ?? ''));
  const duplicate = (key: string) =>
    props.warnings.some(
      (w) => w.kind === 'duplicateKey' && w.field.toLowerCase() === `custom:${key.toLowerCase()}`,
    );
  return (
    <fieldset className="field" data-testid="export-props">
      <legend className="field-label">{t('export.customProperties')}</legend>
      <p className="field-help">{props.inherited ? t('export.propsInherited') : t('export.propsOwn')}</p>
      <table className="meta-table props-table">
        <thead>
          <tr>
            <th scope="col">{t('export.propKey')}</th>
            <th scope="col">{t('export.propValue')}</th>
            <th scope="col">PDF</th>
            <th scope="col">DOCX</th>
            <th scope="col">
              <span className="visually-hidden">{t('export.propRemove')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {props.props.map((p, index) => {
            const formats = p.formats ?? ['pdf', 'docx'];
            const toggle = (f: MetadataFormat, on: boolean) => {
              edit((list) =>
                list.map((x) =>
                  x.id === p.id
                    ? { ...x, formats: on ? [...new Set([...formats, f])] : formats.filter((y) => y !== f) }
                    : x,
                ),
              );
            };
            return (
              <tr key={p.id} data-testid={`prop-row-${String(index)}`}>
                <td>
                  <input
                    aria-label={t('export.propKey')}
                    data-testid={`prop-key-${String(index)}`}
                    value={p.key}
                    onChange={(e) => {
                      const key = e.target.value;
                      edit((list) =>
                        list.map((x) => (x.id === p.id ? { ...x, key: key === '' ? ' ' : key } : x)),
                      );
                    }}
                  />
                  {duplicate(p.key) && (
                    <span className="badge badge--warning">{t('export.metaWarning.duplicateKey')}</span>
                  )}
                </td>
                <td>
                  <input
                    aria-label={t('export.propValue')}
                    data-testid={`prop-value-${String(index)}`}
                    value={valueOf(p)}
                    onChange={(e) => {
                      const v = e.target.value;
                      edit((list) =>
                        list.map((x) =>
                          x.id === p.id
                            ? { ...x, value: typeof x.value === 'string' ? v : { ...x.value, [locale]: v } }
                            : x,
                        ),
                      );
                    }}
                  />
                </td>
                {(['pdf', 'docx'] as const).map((f) => (
                  <td key={f}>
                    <input
                      type="checkbox"
                      aria-label={`${p.key} → ${f.toUpperCase()}`}
                      data-testid={`prop-${f}-${String(index)}`}
                      checked={formats.includes(f)}
                      onChange={(e) => {
                        toggle(f, e.target.checked);
                      }}
                    />
                  </td>
                ))}
                <td>
                  <button
                    type="button"
                    className="button button--small button--danger"
                    data-testid={`prop-remove-${String(index)}`}
                    onClick={() => {
                      edit((list) => list.filter((x) => x.id !== p.id));
                    }}
                  >
                    {t('export.propRemove')}
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="button-row">
        <button
          type="button"
          className="button button--small"
          data-testid="prop-add"
          onClick={() => {
            apply((d) => addVariantProperty(d, variant.id, t('export.newPropKey'), ''));
          }}
        >
          {t('export.propAdd')}
        </button>
        {!props.inherited && (
          <button
            type="button"
            className="button button--small"
            data-testid="prop-reset"
            onClick={() => {
              apply((d) => resetVariantProperties(d, variant.id));
            }}
          >
            {t('export.propsReset')}
          </button>
        )}
      </div>
      {props.format === 'pdf' && <p className="field-help">{t('export.pdfReservedKeys')}</p>}
    </fieldset>
  );
}
