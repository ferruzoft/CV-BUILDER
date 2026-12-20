import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { HelpTopic } from '@shared/help-topics';

export type { HelpTopic } from '@shared/help-topics';

/**
 * A "?" button next to a technical term that shows a short explanation (a toggletip, ADR 0023): opened with
 * a click, Enter or Space, closed with Escape or a click elsewhere. The text appears in a live region, so
 * screen readers announce it; nothing depends on hovering.
 */
export function HelpTip({ topic, term }: { topic: HelpTopic; term: string }) {
  const { t } = useTranslation();
  const id = useId();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <span className="help-tip" ref={root}>
      <button
        type="button"
        className="help-tip__button"
        aria-label={t('help.about', { term })}
        aria-expanded={open}
        aria-controls={`${id}-text`}
        data-testid={`help-${topic}`}
        onClick={() => {
          setOpen((o) => !o);
        }}
      >
        ?
      </button>
      <span
        id={`${id}-text`}
        role="status"
        className="help-tip__bubble"
        data-open={open}
        data-testid={`help-${topic}-text`}
      >
        {open ? t(`help.${topic}`) : ''}
      </span>
    </span>
  );
}
