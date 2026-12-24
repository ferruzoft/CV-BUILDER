import { errorText } from '../store/error-text';

/**
 * The message of a call to main that failed and that nothing in the window handled, or null for any other rejection.
 * One listener in `App` shows it, so no button can fail in silence (SA-20261223-30).
 */
export function failedCallMessage(reason: unknown): string | null {
  const text = reason instanceof Error ? reason.message : '';
  return text.startsWith('Error invoking remote method') ? errorText(reason) : null;
}
