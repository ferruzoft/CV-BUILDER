import { useEffect, useLayoutEffect, useRef } from 'react';

const FOCUSABLE = 'button, select, input, [tabindex]:not([tabindex="-1"])';

/**
 * Keyboard rules of a modal dialog, handled on the document (so they still work after a click on the
 * backdrop or on the dialog's text moved focus to the page): Escape calls `onEscape`; Tab and Shift+Tab stay
 * inside the dialog, and bring focus back into it from anywhere. When the dialog closes, focus returns to
 * the element that had it before (the button that opened it).
 */
export function useModalKeys(
  getDialog: () => HTMLElement | null,
  onEscape: () => void,
  active: boolean,
): void {
  const escape = useRef(onEscape);
  const dialog = useRef(getDialog);
  // The latest callbacks, without re-adding the listener on every render.
  useLayoutEffect(() => {
    escape.current = onEscape;
    dialog.current = getDialog;
  });

  useEffect(() => {
    if (!active) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        escape.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const container = dialog.current();
      if (!container) return;
      const focusable = [...container.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (el) => !el.hasAttribute('disabled'),
      );
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      const inside = container.contains(document.activeElement);
      if (!inside) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      if (opener?.isConnected === true) opener.focus();
    };
  }, [active]);
}
