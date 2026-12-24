import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { textWithFallback, type LocalizedText } from '@core/i18n/locales';
import { isRecord } from '@core/util/text';
import { itemValue } from '@core/model/item-value';
import type { CvDocument, RatingStyle, Variant } from '@core/model/schema';
import {
  addVariant,
  duplicateVariant,
  moveVariantSection,
  removeVariant,
  setVariantItemVisible,
  setVariantSectionLimit,
  setVariantSectionVisible,
  setVariantTextOverride,
  variantSectionOrder,
} from '@core/variants/operations';
import { DEFAULT_FILENAME_TEMPLATE, PAGE_SIZES, RATING_STYLES, type PageSize } from '@core/variants/schema';
import { withoutKey } from '@core/util/object';
import { itemSummary } from '../editor/item-summary';
import { PreviewPane } from '../preview/PreviewPane';
import { useOutputSettings } from '../store/output-settings';
import { useProjectStore } from '../store/project-store';
import { activeVariantOf, editVariant } from '../store/variants';
import { OfferMatch } from '../variants/OfferMatch';
import { HelpTip } from '../help/HelpTip';
import type { PreviewSource } from '../preview/preview-window';
import { confirmAction } from '../feedback/feedback-store';
import { notifyUndoable } from '../feedback/undo-notice';

type Tab = 'settings' | 'content' | 'compare' | 'offer';

const apply = (op: (doc: CvDocument) => CvDocument, options?: { checkpoint?: boolean }) => {
  useProjectStore.getState().apply(op, options);
};

export function VariantsScreen() {
  const { t } = useTranslation();
  const ids = useId();
  const doc = useProjectStore((s) => s.document);
  const activeId = useOutputSettings((s) => s.activeVariantId);
  const setActive = (id: string) => {
    useOutputSettings.getState().update({ activeVariantId: id });
  };
  const [tab, setTab] = useState<Tab>('settings');
  const variant = doc ? activeVariantOf(doc, activeId) : null;
  const [localeState, setLocale] = useState<string | null>(null);
  if (!doc || !variant) return null;
  const locale = localeState && doc.locales.available.includes(localeState) ? localeState : variant.locale;

  const create = (from?: Variant) => {
    const name = from ? t('variants.copyOf', { name: from.name }) : t('variants.newName');
    const result = from ? duplicateVariant(doc, from.id, name) : addVariant(doc, name);
    if (typeof result === 'string') return;
    apply(() => result.document);
    setActive(result.id);
  };

  return (
    <div className={`variants${tab === 'compare' ? ' variants--wide' : ''}`}>
      <section className="variants__list card" aria-labelledby={`${ids}-list`}>
        <h2 id={`${ids}-list`}>{t('variants.list')}</h2>
        <ul className="variant-list" data-testid="variants-list">
          {doc.variants.map((v) => (
            <li key={v.id}>
              <label
                className={`variant-list__item${v.id === variant.id ? ' variant-list__item--active' : ''}`}
              >
                <input
                  type="radio"
                  name={`${ids}-active`}
                  data-testid={`variant-select-${v.id}`}
                  checked={v.id === variant.id}
                  onChange={() => {
                    setActive(v.id);
                  }}
                />
                <span>
                  <strong>{v.name}</strong>
                  <span className="muted"> · {v.locale}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
        <div className="button-row">
          <button
            type="button"
            className="button button--small"
            data-testid="variant-new"
            onClick={() => {
              create();
            }}
          >
            {t('variants.new')}
          </button>
          <button
            type="button"
            className="button button--small"
            data-testid="variant-duplicate"
            onClick={() => {
              create(variant);
            }}
          >
            {t('variants.duplicate')}
          </button>
          <button
            type="button"
            className="button button--small button--danger"
            data-testid="variant-delete"
            disabled={doc.variants.length <= 1}
            title={doc.variants.length <= 1 ? t('variants.lastOne') : undefined}
            onClick={() => {
              const target = variant;
              void (async () => {
                const ok = await confirmAction({
                  title: t('confirm.deleteVariant.title', { name: target.name }),
                  body: t('confirm.deleteVariant.body'),
                  confirmLabel: t('confirm.delete'),
                  tone: 'danger',
                });
                const current = useProjectStore.getState().document;
                if (!ok || !current) return;
                const next = removeVariant(current, target.id);
                if (typeof next === 'string') return;
                apply(() => next, { checkpoint: true });
                setActive(next.variants[0]?.id ?? '');
                notifyUndoable(t('done.variantDeleted', { name: target.name }), t('done.undo'));
              })();
            }}
          >
            {t('variants.delete')}
          </button>
        </div>
        <p className="field-help">{t('variants.listHint')}</p>
      </section>

      <div className="variants__body">
        <div role="tablist" aria-label={t('variants.tabs')} className="aside-tabs">
          {(['settings', 'content', 'compare', 'offer'] as const).map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`${ids}-tab-${id}`}
              aria-selected={tab === id}
              aria-controls={`${ids}-panel`}
              className="aside-tabs__tab"
              data-testid={`variant-tab-${id}`}
              onClick={() => {
                setTab(id);
              }}
            >
              {t(`variants.tab.${id}`)}
            </button>
          ))}
          <span className="spacer" />
          <label className="inline-field">
            <span className="field-label">{t('variants.editLanguage')}</span>
            <select
              data-testid="variants-locale"
              value={locale}
              onChange={(e) => {
                setLocale(e.target.value);
              }}
            >
              {doc.locales.available.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div role="tabpanel" id={`${ids}-panel`} aria-labelledby={`${ids}-tab-${tab}`}>
          {tab === 'settings' && (
            <VariantSettings key={variant.id} doc={doc} variant={variant} locale={locale} />
          )}
          {tab === 'content' && <VariantContent doc={doc} variant={variant} locale={locale} />}
          {tab === 'compare' && <VariantCompare doc={doc} variant={variant} locale={locale} />}
          {tab === 'offer' && <OfferMatch doc={doc} variant={variant} onUseVariant={setActive} />}
        </div>
      </div>

      {tab !== 'compare' && (
        <aside className="variants__preview">
          <PreviewPane
            locale={locale}
            variant={variant}
            windowSource={{ origin: 'variants', kind: 'single', variantId: variant.id, locale }}
          />
        </aside>
      )}
    </div>
  );
}

function VariantSettings({ doc, variant, locale }: { doc: CvDocument; variant: Variant; locale: string }) {
  const { t, i18n } = useTranslation();
  const ids = useId();
  const themes = useOutputSettings((s) => s.themes);
  const icons = useOutputSettings((s) => s.icons);
  const [name, setName] = useState(variant.name);
  const edit = (update: (v: Variant) => Variant) => {
    editVariant(variant.id, update);
  };
  return (
    <section className="card" aria-label={t('variants.tab.settings')}>
      <div className="field-row">
        <div className="field">
          <label className="field-label" htmlFor={`${ids}-name`}>
            {t('variants.name')}
          </label>
          <input
            id={`${ids}-name`}
            data-testid="variant-name"
            value={name}
            maxLength={80}
            onChange={(e) => {
              // The field may be empty while typing; only a non-empty name is saved.
              const next = e.target.value;
              setName(next);
              if (next.trim() !== '') edit((v) => ({ ...v, name: next }));
            }}
            onBlur={() => {
              if (name.trim() === '') setName(variant.name);
            }}
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor={`${ids}-locale`}>
            {t('variants.language')}
          </label>
          <select
            id={`${ids}-locale`}
            data-testid="variant-locale"
            value={variant.locale}
            onChange={(e) => {
              const l = e.target.value;
              edit((v) => ({ ...v, locale: l }));
            }}
          >
            {doc.locales.available.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="field-row field-row--3">
        <div className="field">
          <label className="field-label" htmlFor={`${ids}-theme`}>
            {t('export.theme')}
          </label>
          <select
            id={`${ids}-theme`}
            data-testid="variant-theme"
            value={variant.themeId}
            onChange={(e) => {
              const themeId = e.target.value;
              edit((v) => ({ ...v, themeId }));
            }}
          >
            {themes.map((th) => (
              <option key={th.id} value={th.id}>
                {textWithFallback(th.name, i18n.language, 'en')}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label className="field-label" htmlFor={`${ids}-page`}>
            {t('export.pageSize')}
          </label>
          <select
            id={`${ids}-page`}
            data-testid="variant-page"
            value={variant.pageSize}
            onChange={(e) => {
              const pageSize = e.target.value as PageSize;
              edit((v) => ({ ...v, pageSize }));
            }}
          >
            {PAGE_SIZES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label className="field-label" htmlFor={`${ids}-rating`}>
            {t('variants.ratingStyle')}
          </label>
          <select
            id={`${ids}-rating`}
            data-testid="variant-rating"
            value={variant.ratingStyle ?? ''}
            onChange={(e) => {
              const style = e.target.value as RatingStyle | '';
              edit((v) => {
                // The icon picker shows only with the icon style: another style drops the variant's icon.
                const rest = style === 'icon' ? v : withoutKey(v, 'ratingIcon');
                return style === '' ? withoutKey(rest, 'ratingStyle') : { ...rest, ratingStyle: style };
              });
            }}
          >
            <option value="">{t('variants.themeDefault')}</option>
            {RATING_STYLES.map((r) => (
              <option key={r} value={r}>
                {t(`themes.rating.${r}`)}
              </option>
            ))}
          </select>
        </div>
        {variant.ratingStyle === 'icon' && (
          <div className="field">
            <label className="field-label" htmlFor={`${ids}-icon`}>
              {t('variants.ratingIcon')}
            </label>
            <select
              id={`${ids}-icon`}
              data-testid="variant-rating-icon"
              value={variant.ratingIcon ?? ''}
              onChange={(e) => {
                const id = e.target.value;
                edit((v) => (id === '' ? withoutKey(v, 'ratingIcon') : { ...v, ratingIcon: id }));
              }}
            >
              <option value="">{t('variants.ratingIconDefault')}</option>
              {icons.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
      <div className="field">
        <span className="label-with-help">
          <label className="field-label" htmlFor={`${ids}-role`}>
            {t('variants.targetRole', { locale })}
          </label>
          <HelpTip topic="targetRole" term={t('variants.targetRole', { locale })} />
        </span>
        <input
          id={`${ids}-role`}
          data-testid="variant-target-role"
          value={variant.targetRole?.[locale] ?? ''}
          onChange={(e) => {
            const value = e.target.value;
            edit((v) => {
              const roles = { ...v.targetRole, [locale]: value };
              const filled = Object.fromEntries(Object.entries(roles).filter(([, x]) => x.trim() !== ''));
              return Object.keys(filled).length === 0
                ? withoutKey(v, 'targetRole')
                : { ...v, targetRole: filled };
            });
          }}
        />
        <span className="field-help">{t('variants.targetRoleHelp')}</span>
      </div>
      <div className="field">
        <label className="field-label" htmlFor={`${ids}-template`}>
          {t('export.filenameTemplate')}
        </label>
        <input
          id={`${ids}-template`}
          data-testid="variant-template"
          value={variant.filenameTemplate ?? DEFAULT_FILENAME_TEMPLATE}
          maxLength={200}
          onChange={(e) => {
            const template = e.target.value;
            edit((v) => ({ ...v, filenameTemplate: template }));
          }}
        />
        <span className="field-help">{t('export.filenameHelp')}</span>
      </div>
    </section>
  );
}

function VariantContent({ doc, variant, locale }: { doc: CvDocument; variant: Variant; locale: string }) {
  const { t } = useTranslation();
  const order = variantSectionOrder(doc, variant);
  const fallback = doc.locales.default;
  return (
    <section className="card" aria-label={t('variants.tab.content')}>
      <p className="muted">{t('variants.contentHint')}</p>
      <ol className="variant-sections">
        {order.map((sectionId, index) => {
          const section = doc.sections.find((s) => s.id === sectionId);
          if (!section) return null;
          const ov = variant.sections?.[section.id] ?? {};
          const visible = ov.visible ?? section.visible;
          const title = textWithFallback(ov.title ?? section.title, locale, fallback);
          const dated = section.fields.some((f) => f.role === 'period' || f.role === 'date');
          const bullets = section.fields.some((f) => f.type === 'list');
          const summaryField =
            section.role === 'summary'
              ? section.fields.find((f) => f.type === 'longText' || f.type === 'text')
              : undefined;
          const summaryItem = section.items[0];
          return (
            <li key={section.id} className={`variant-section${visible ? '' : ' variant-section--hidden'}`}>
              <div className="variant-section__head">
                <label className="checkbox">
                  <input
                    type="checkbox"
                    data-testid={`vsection-${section.id}`}
                    checked={visible}
                    onChange={(e) => {
                      const on = e.target.checked;
                      apply((d) => setVariantSectionVisible(d, variant.id, section.id, on));
                    }}
                  />
                  <strong>{title || section.id}</strong>
                </label>
                <span className="spacer" />
                <button
                  type="button"
                  className="button button--small button--icon"
                  aria-label={t('variants.moveUp', { name: title })}
                  data-testid={`vsection-up-${section.id}`}
                  disabled={index === 0}
                  onClick={() => {
                    apply((d) => moveVariantSection(d, variant.id, section.id, -1));
                  }}
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="button button--small button--icon"
                  aria-label={t('variants.moveDown', { name: title })}
                  data-testid={`vsection-down-${section.id}`}
                  disabled={index === order.length - 1}
                  onClick={() => {
                    apply((d) => moveVariantSection(d, variant.id, section.id, 1));
                  }}
                >
                  ↓
                </button>
              </div>
              {visible && (
                <details className="variant-section__details">
                  <summary>{t('variants.items', { count: section.items.length })}</summary>
                  {(bullets || dated) && (
                    <div className="field-row">
                      {bullets && (
                        <label className="field">
                          <span className="field-label">{t('variants.maxBullets')}</span>
                          <input
                            type="number"
                            min={0}
                            max={50}
                            data-testid={`vlimit-bullets-${section.id}`}
                            value={ov.maxBullets ?? ''}
                            onChange={(e) => {
                              const n =
                                e.target.value === ''
                                  ? undefined
                                  : Math.max(0, Math.min(50, Math.round(Number(e.target.value))));
                              apply((d) =>
                                setVariantSectionLimit(d, variant.id, section.id, 'maxBullets', n),
                              );
                            }}
                          />
                        </label>
                      )}
                      {dated && (
                        <label className="field">
                          <span className="field-label">{t('variants.hideEndedBefore')}</span>
                          <input
                            type="number"
                            min={1900}
                            max={2200}
                            data-testid={`vlimit-year-${section.id}`}
                            value={ov.hideEndedBefore ?? ''}
                            onChange={(e) => {
                              const n = Number(e.target.value);
                              const year =
                                e.target.value === '' || n < 1900 || n > 2200 ? undefined : Math.round(n);
                              apply((d) =>
                                setVariantSectionLimit(d, variant.id, section.id, 'hideEndedBefore', year),
                              );
                            }}
                          />
                        </label>
                      )}
                    </div>
                  )}
                  <ul className="variant-items">
                    {section.items.map((item) => (
                      <li key={item.id}>
                        <label className="checkbox">
                          <input
                            type="checkbox"
                            data-testid={`vitem-${section.id}-${item.id}`}
                            checked={ov.items?.[item.id] ?? item.visible}
                            onChange={(e) => {
                              const on = e.target.checked;
                              apply((d) => setVariantItemVisible(d, variant.id, section.id, item.id, on));
                            }}
                          />
                          <span>{itemSummary(section, item, locale, fallback) || item.id}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              {visible && summaryField && summaryItem && (
                <div className="field">
                  <label className="field-label" htmlFor={`summary-${variant.id}`}>
                    {t('variants.summaryOverride', { locale })}
                  </label>
                  <textarea
                    id={`summary-${variant.id}`}
                    rows={4}
                    data-testid="variant-summary"
                    value={
                      variant.textOverrides?.find(
                        (o) =>
                          o.sectionId === section.id &&
                          o.itemId === summaryItem.id &&
                          o.fieldId === summaryField.id,
                      )?.value[locale] ?? ''
                    }
                    placeholder={summaryText(itemValue(summaryItem, summaryField.id), locale, fallback)}
                    onChange={(e) => {
                      const value = e.target.value;
                      apply((d) =>
                        setVariantTextOverride(
                          d,
                          variant.id,
                          { sectionId: section.id, itemId: summaryItem.id, fieldId: summaryField.id },
                          locale,
                          value,
                        ),
                      );
                    }}
                  />
                  <span className="field-help">{t('variants.summaryHelp')}</span>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** The summary as the document has it: one text, or one per language. */
function summaryText(value: unknown, locale: string, fallback: string): string {
  if (typeof value === 'string') return value;
  return isRecord(value) ? textWithFallback(value as LocalizedText, locale, fallback) : '';
}

function VariantCompare({ doc, variant, locale }: { doc: CvDocument; variant: Variant; locale: string }) {
  const { t } = useTranslation();
  const ids = useId();
  const others = doc.variants.filter((v) => v.id !== variant.id);
  const [otherId, setOtherId] = useState(others[0]?.id ?? '');
  const other = doc.variants.find((v) => v.id === otherId && v.id !== variant.id) ?? others[0];
  if (!other) return <p className="muted card">{t('variants.compareNeedsTwo')}</p>;
  // The preview window shows both, side by side, as here (ADR 0025).
  const compareSource: PreviewSource = {
    origin: 'compare',
    kind: 'compare',
    variantIds: [variant.id, other.id],
    locale,
  };
  return (
    <section className="variant-compare" aria-label={t('variants.tab.compare')}>
      <label className="inline-field" htmlFor={`${ids}-with`}>
        <span className="field-label">{t('variants.compareWith', { name: variant.name })}</span>
        <select
          id={`${ids}-with`}
          data-testid="compare-with"
          value={other.id}
          onChange={(e) => {
            setOtherId(e.target.value);
          }}
        >
          {others.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name}
            </option>
          ))}
        </select>
      </label>
      <div className="variant-compare__panes">
        <PreviewPane
          locale={locale}
          variant={variant}
          title={variant.name}
          testId="compare-a"
          windowSource={compareSource}
        />
        <PreviewPane
          locale={locale}
          variant={other}
          title={other.name}
          testId="compare-b"
          windowSource={compareSource}
        />
      </div>
    </section>
  );
}
