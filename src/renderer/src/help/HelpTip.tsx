import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { HelpTopic } from '@shared/help-topics';

export type { HelpTopic } from '@shared/help-topics';

/**
 * A "?" button next to a technical term that shows a short explanation (a toggletip, ADR 0023): opened with
 * a click, Enter or Space, closed with Escape or a click elsewhere. Nothing depends on hovering.
 *
 * The visible bubble is a popover in the page's top layer, placed against the "?" with CSS anchor positioning
 * and flipped left or up when it does not fit (ADR 0025), so no scrolling panel can clip it. Screen readers get
 * the same text from a live region that stays in the page; the bubble is hidden from them, or they would read
 * it twice.
 */
export function HelpTip({ topic, term }: { topic: HelpTopic; term: string }) {
  const { t } = useTranslation();
  const id = useId();
  // useId gives strings like ":r1:"; a CSS dashed ident takes letters, digits, "-" and "_" only.
  const anchor = `--help-${id.replace(/[^\w-]/g, '_')}`;
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const bubble = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const el = bubble.current;
    if (!el) return;
    if (open && !el.matches(':popover-open')) el.showPopover();
    if (!open && el.matches(':popover-open')) el.hidePopover();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!root.current?.contains(target)) setOpen(false);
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

  const text = open ? t(`help.${topic}`) : '';
  return (
    <span className="help-tip" ref={root}>
      <button
        type="button"
        className="help-tip__button"
        style={{ anchorName: anchor }}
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
      {/* Closed: empty but present in the page, so the text is announced when it fills. */}
      <span id={`${id}-text`} role="status" className="visually-hidden" data-testid={`help-${topic}-text`}>
        {text}
      </span>
      <span
        ref={bubble}
        popover="manual"
        className="help-tip__bubble"
        style={{ positionAnchor: anchor }}
        aria-hidden="true"
        data-testid={`help-${topic}-bubble`}
      >
        {text}
      </span>
    </span>
  );
}
