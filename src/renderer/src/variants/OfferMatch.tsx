import { useDeferredValue, useEffect, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  matchOffer,
  rankVariants,
  showItems,
  variantCoverages,
  type TermMatch,
  type VariantCoverage,
} from '@core/matching/offer';
import type { CvDocument, Variant } from '@core/model/schema';
import { updateVariant } from '@core/variants/operations';
import { useProjectStore } from '../store/project-store';
import { HelpTip } from '../help/HelpTip';

const MAX_OFFER = 50_000;
/** Milliseconds of comparing before the window gets its turn. */
const SLICE = 30;

/** The variants, the one that covers the offer best first; empty until all are compared. */
function useRanking(doc: CvDocument, offer: string): VariantCoverage[] {
  const [done, setDone] = useState<{ doc: CvDocument; offer: string; ranking: VariantCoverage[] }>();
  useEffect(() => {
    if (offer.trim() === '' || doc.variants.length < 2) return;
    const steps = variantCoverages(doc, offer);
    const compared: VariantCoverage[] = [];
    const work = () => {
      const until = performance.now() + SLICE;
      do {
        const step = steps.next();
        if (step.done) {
          setDone({ doc, offer, ranking: rankVariants(compared) });
          return;
        }
        compared.push(step.value);
      } while (performance.now() < until);
      timer = window.setTimeout(work);
    };
    let timer = window.setTimeout(work);
    return () => {
      window.clearTimeout(timer);
    };
  }, [doc, offer]);
  return done?.doc === doc && done.offer === offer ? done.ranking : [];
}

/**
 * Job offer matching. Everything runs here, locally: the offer is never sent anywhere and is not
 * saved. Suggestions only show items the user already wrote; nothing is rewritten.
 */
export function OfferMatch(props: { doc: CvDocument; variant: Variant; onUseVariant: (id: string) => void }) {
  const { t } = useTranslation();
  const ids = useId();
  const { doc, variant } = props;
  const [offer, setOffer] = useState('');
  const deferred = useDeferredValue(offer);
  const match = useMemo(
    () => (deferred.trim() === '' ? null : matchOffer(doc, variant, deferred)),
    [doc, variant, deferred],
  );
  const ranking = useRanking(doc, deferred);
  const group = (status: TermMatch['status']) => match?.terms.filter((m) => m.status === status) ?? [];

  const show = (items: { sectionId: string; itemId: string }[]) => {
    useProjectStore.getState().apply((d) => updateVariant(d, variant.id, (v) => showItems(v, items)));
  };

  return (
    <section className="card offer" aria-labelledby={`${ids}-title`}>
      <div className="label-with-help">
        <h2 id={`${ids}-title`}>{t('offer.title')}</h2>
        <HelpTip topic="offer" term={t('offer.title')} />
      </div>
      <p className="muted">{t('offer.hint')}</p>
      <label className="field">
        <span className="field-label">{t('offer.paste')}</span>
        <textarea
          rows={8}
          data-testid="offer-text"
          maxLength={MAX_OFFER}
          value={offer}
          onChange={(e) => {
            setOffer(e.target.value);
          }}
        />
      </label>
      {match && (
        <div data-testid="offer-result" data-coverage={Math.round(match.coverage * 100)}>
          <p>
            <strong>
              {t('offer.coverage', { percent: Math.round(match.coverage * 100), name: variant.name })}
            </strong>
          </p>
          {ranking.length > 1 && ranking[0]?.variantId !== variant.id && (
            <p className="notice" data-testid="offer-best">
              {t('offer.better', {
                name: ranking[0]?.name ?? '',
                percent: Math.round((ranking[0]?.coverage ?? 0) * 100),
              })}{' '}
              <button
                type="button"
                className="button button--small"
                data-testid="offer-use-best"
                onClick={() => {
                  if (ranking[0]) props.onUseVariant(ranking[0].variantId);
                }}
              >
                {t('offer.useVariant')}
              </button>
            </p>
          )}
          <TermGroup title={t('offer.present')} terms={group('present')} status="present" />
          <TermGroup title={t('offer.hidden')} terms={group('hidden')} status="hidden" onShow={show} />
          <TermGroup title={t('offer.missing')} terms={group('missing')} status="missing" />
          <p className="field-help">{t('offer.noRewrite')}</p>
        </div>
      )}
    </section>
  );
}

function TermGroup(props: {
  title: string;
  terms: TermMatch[];
  status: TermMatch['status'];
  onShow?: (items: { sectionId: string; itemId: string }[]) => void;
}) {
  const { t } = useTranslation();
  if (props.terms.length === 0) return null;
  return (
    <div className={`offer-group offer-group--${props.status}`}>
      <h3>
        {props.title} ({props.terms.length})
      </h3>
      <ul className="offer-terms">
        {props.terms.map((term) => (
          <li key={term.term} data-testid="offer-term" data-status={term.status} data-term={term.term}>
            <span className="offer-term__name">{term.display}</span>
            {props.onShow &&
              term.items.map((item) => (
                <button
                  key={`${item.sectionId}/${item.itemId}`}
                  type="button"
                  className="button button--small"
                  data-testid={`offer-show-${item.sectionId}-${item.itemId}`}
                  onClick={() => {
                    props.onShow?.([item]);
                  }}
                >
                  {t('offer.show', { label: item.label })}
                </button>
              ))}
          </li>
        ))}
      </ul>
    </div>
  );
}
