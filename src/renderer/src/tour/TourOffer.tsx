import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useModalKeys } from './focus-trap';
import { useTour } from './tour-store';

/** Offered once a CV is open, the first time: start the tour, ask again next time, or never. */
export function TourOffer() {
  const { t } = useTranslation();
  const id = useId();
  const offer = useTour((s) => s.offer);
  const { start, dismissOffer } = useTour();
  const primary = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);

  useModalKeys(
    () => dialog.current,
    () => {
      dismissOffer(false);
    },
    offer,
  );

  useEffect(() => {
    if (offer) primary.current?.focus();
  }, [offer]);

  if (!offer) return null;

  return (
    <div className="tour" data-testid="tour-offer">
      <div className="tour__backdrop" />
      <div
        ref={dialog}
        className="tour__bubble tour__bubble--center"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-body`}
      >
        <h2 id={`${id}-title`}>{t('tour.offer.title')}</h2>
        <p id={`${id}-body`}>{t('tour.offer.body')}</p>
        <div className="tour__actions">
          <button
            type="button"
            className="button button--link"
            data-testid="tour-offer-never"
            onClick={() => {
              dismissOffer(true);
            }}
          >
            {t('tour.offer.never')}
          </button>
          <span className="tour__spacer" />
          <button
            type="button"
            className="button"
            data-testid="tour-offer-later"
            onClick={() => {
              dismissOffer(false);
            }}
          >
            {t('tour.offer.later')}
          </button>
          <button
            ref={primary}
            type="button"
            className="button button--primary"
            data-testid="tour-offer-start"
            onClick={start}
          >
            {t('tour.offer.start')}
          </button>
        </div>
      </div>
    </div>
  );
}
