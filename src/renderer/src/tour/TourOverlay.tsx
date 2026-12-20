import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { InterfacePreferences } from '../settings/InterfacePreferences';
import { useNavigation } from '../store/navigation';
import { useModalKeys } from './focus-trap';
import { TOUR_STEPS } from './steps';
import { useTour } from './tour-store';

const GAP = 16;
const PAD = 6;

/** The guided tour: one highlighted element (or a centered card) at a time, over a dimmed app. */
export function TourOverlay() {
  const step = useTour((s) => s.step);
  const stop = useTour((s) => s.stop);
  useModalKeys(() => document.querySelector<HTMLElement>('[data-testid="tour-bubble"]'), stop, step !== null);
  return step === null ? null : <TourStepView key={step} index={step} />;
}

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

function TourStepView({ index }: { index: number }) {
  const { t } = useTranslation();
  const id = useId();
  const def = TOUR_STEPS[index] ?? TOUR_STEPS[0];
  const { next, back, stop } = useTour();
  const go = useNavigation((s) => s.go);
  const setExportMode = useNavigation((s) => s.setExportMode);
  const bubble = useRef<HTMLDivElement>(null);
  /** null while looking for the element; 'none' when it never appeared (the bubble is centered then). */
  const [target, setTarget] = useState<Box | 'none' | null>(null);
  const [viewport, setViewport] = useState({ width: window.innerWidth, height: window.innerHeight });
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const last = index === TOUR_STEPS.length - 1;

  // Show the step's screen, then wait for its element (screens render after navigation).
  useEffect(() => {
    if (def?.screen) go(def.screen);
    // The export steps describe the single-file tab (form, preview, ATS review).
    if (def?.screen === 'export') setExportMode('single');
    const selector = def?.target;
    let frame = 0;
    let tries = 0;
    const measure = () => {
      if (selector === undefined) return;
      const element = document.querySelector(selector);
      if (!element) {
        if (tries++ < 180) frame = requestAnimationFrame(measure);
        else setTarget('none');
        return;
      }
      element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const r = element.getBoundingClientRect();
      setTarget({ top: r.top, left: r.left, width: r.width, height: r.height });
    };
    measure();
    const onResize = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
      tries = 0;
      measure();
    };
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', onResize);
    };
  }, [def, go, setExportMode]);

  // Place the bubble beside the element: right, left, below or above — whichever fits — else centered.
  useLayoutEffect(() => {
    const b = bubble.current;
    if (!b) return;
    const w = b.offsetWidth;
    const h = b.offsetHeight;
    const vw = viewport.width;
    const vh = viewport.height;
    const clamp = (v: number, max: number) => Math.min(Math.max(v, GAP), Math.max(GAP, max - GAP));
    if (!def?.target || target === 'none') {
      setPosition({ top: (vh - h) / 2, left: (vw - w) / 2 });
      return;
    }
    if (target === null) return;
    const right = target.left + target.width + GAP;
    const left = target.left - GAP - w;
    const below = target.top + target.height + GAP;
    const above = target.top - GAP - h;
    if (right + w <= vw - GAP) setPosition({ top: clamp(target.top, vh - h), left: right });
    else if (left >= GAP) setPosition({ top: clamp(target.top, vh - h), left });
    else if (below + h <= vh - GAP) setPosition({ top: below, left: clamp(target.left, vw - w) });
    else if (above >= GAP) setPosition({ top: above, left: clamp(target.left, vw - w) });
    else setPosition({ top: (vh - h) / 2, left: (vw - w) / 2 });
  }, [def, target, viewport, t]);

  // Focus the main button of each step, so the keyboard flows through the tour.
  const placed = position !== null;
  useEffect(() => {
    if (placed) bubble.current?.querySelector<HTMLButtonElement>('[data-tour-primary]')?.focus();
  }, [placed]);

  const stepId = def?.id ?? 'welcome';
  return (
    <div className="tour" data-testid="tour" data-step={stepId}>
      {def?.target && target !== null && target !== 'none' ? (
        <div
          className="tour__spotlight"
          data-testid="tour-spotlight"
          style={{
            top: target.top - PAD,
            left: target.left - PAD,
            width: target.width + PAD * 2,
            height: target.height + PAD * 2,
          }}
        />
      ) : (
        <div className="tour__backdrop" />
      )}
      <div
        ref={bubble}
        className="tour__bubble"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-body`}
        data-testid="tour-bubble"
        style={position ? { top: position.top, left: position.left } : { visibility: 'hidden' }}
      >
        <p className="tour__progress muted" data-testid="tour-progress">
          {t('tour.progress', { current: index + 1, total: TOUR_STEPS.length })}
        </p>
        <h2 id={`${id}-title`}>{t(`tour.steps.${stepId}.title`)}</h2>
        <p id={`${id}-body`}>{t(`tour.steps.${stepId}.body`)}</p>
        {stepId === 'welcome' && <InterfacePreferences compact />}
        <div className="tour__actions">
          <button type="button" className="button button--link" data-testid="tour-skip" onClick={stop}>
            {t('tour.skip')}
          </button>
          <span className="tour__spacer" />
          {index > 0 && (
            <button type="button" className="button" data-testid="tour-back" onClick={back}>
              {t('tour.back')}
            </button>
          )}
          <button
            type="button"
            className="button button--primary"
            data-testid="tour-next"
            data-tour-primary
            onClick={next}
          >
            {last ? t('tour.finish') : t('tour.next')}
          </button>
        </div>
      </div>
    </div>
  );
}
