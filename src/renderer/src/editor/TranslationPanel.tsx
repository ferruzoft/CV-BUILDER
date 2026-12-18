import { useTranslation } from 'react-i18next';
import type { TranslationGap } from '@core/i18n/translation-status';
import type { CvDocument } from '@core/model/schema';
import { useProjectStore } from '../store/project-store';
import { itemSummary } from './item-summary';
import { useLabel } from './useLabel';

const MAX_LISTED = 200;

/** Areas that have an editor in this phase (metadata/rating labels come in later phases). */
function isEditable(gap: TranslationGap): boolean {
  return ['profile', 'sectionTitle', 'sectionFootnote', 'item'].includes(gap.target.area);
}

export function TranslationPanel({ gaps }: { gaps: readonly TranslationGap[] }) {
  const { t } = useTranslation();
  const label = useLabel();
  const doc = useProjectStore((s) => s.document);
  const focusOn = useProjectStore((s) => s.focusOn);
  const setEditLocale = useProjectStore((s) => s.setEditLocale);
  if (!doc) return null;

  const describe = (gap: TranslationGap): string => describeGap(gap, doc, label, t);

  return (
    <section className="translation-panel" aria-labelledby="pending-title" data-testid="translation-panel">
      <h2 id="pending-title">
        {t('pending.title')} <span className="badge">{gaps.length}</span>
      </h2>
      {gaps.length === 0 ? (
        <p className="muted">{t('pending.allDone')}</p>
      ) : (
        <ul className="translation-panel__list">
          {gaps.slice(0, MAX_LISTED).map((gap, i) => {
            const editable = isEditable(gap);
            const text = describe(gap);
            return (
              <li key={i}>
                {editable ? (
                  <button
                    type="button"
                    className="link-button"
                    title={t('pending.goTo')}
                    data-testid={gapTestId(gap)}
                    onClick={() => {
                      const first = gap.missing[0];
                      if (first) setEditLocale(first);
                      const target = gap.target;
                      if (target.area === 'profile') focusOn({ fieldId: target.key });
                      else if (target.area === 'item') {
                        focusOn({
                          sectionId: target.sectionId,
                          itemId: target.itemId,
                          fieldId: target.fieldId,
                          ...(target.index !== undefined ? { index: target.index } : {}),
                        });
                      } else if (target.area === 'sectionTitle' || target.area === 'sectionFootnote') {
                        focusOn({
                          sectionId: target.sectionId,
                          fieldId: target.area === 'sectionTitle' ? 'title' : 'footnote',
                        });
                      }
                    }}
                  >
                    {text}
                  </button>
                ) : (
                  <span title={t('pending.laterPhase')}>{text}</span>
                )}
                <span className="translation-panel__locales">{gap.missing.join(', ')}</span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Stable test id derived from the gap target, e.g. `gap-profile-headline`. */
function gapTestId(gap: TranslationGap): string {
  return ['gap', ...Object.values(gap.target)].join('-');
}

function describeGap(
  gap: TranslationGap,
  doc: CvDocument,
  label: ReturnType<typeof useLabel>,
  t: (key: string) => string,
): string {
  const target = gap.target;
  const area = t(`pending.area.${target.area}`);
  if (target.area === 'profile') return `${area} › ${t(`editor.profileFields.${target.key}`)}`;
  if (target.area === 'metadata') return `${area} › ${target.key}`;
  if (target.area === 'customProperty') {
    return `${area} › ${doc.metadata.customProperties.find((p) => p.id === target.propertyId)?.key ?? ''}`;
  }
  if (target.area === 'ratingLevel') return `${area} › ${target.levelId}`;
  const section = doc.sections.find((s) => s.id === target.sectionId);
  const sectionName = section ? label(section.title) || section.id : target.sectionId;
  if (target.area === 'sectionTitle' || target.area === 'sectionFootnote') return `${sectionName} › ${area}`;
  const field = section?.fields.find((f) => f.id === target.fieldId);
  const fieldName = field ? label(field.label) : target.fieldId;
  if (target.area === 'fieldLabel' || target.area === 'optionLabel')
    return `${sectionName} › ${area} › ${fieldName}`;
  const item = section?.items.find((i) => i.id === target.itemId);
  const itemName =
    section && item ? itemSummary(section, item, doc.locales.default, doc.locales.default) : '';
  const shortName = itemName.length > 40 ? `${itemName.slice(0, 39)}…` : itemName || (item?.id ?? '');
  const index = target.index !== undefined ? ` #${target.index + 1}` : '';
  return `${sectionName} › ${shortName} › ${fieldName}${index}`;
}
