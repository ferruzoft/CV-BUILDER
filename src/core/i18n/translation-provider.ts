/**
 * EXTENSION POINT (not implemented in the MVP): assisted translation with the user's own
 * API key. A provider receives one text and returns a SUGGESTION that the user must review
 * and accept in the editor; content is never rewritten automatically.
 *
 * Implementations must:
 *  - live in the main process (the renderer has no network access and must never hold the key);
 *  - be opt-in, disabled by default, with the key stored using Electron `safeStorage`;
 *  - add their host to the session's network allow-list explicitly (see ADR 0005).
 */
import type { LocaleCode } from './locales';

export interface TranslationRequest {
  text: string;
  from: LocaleCode;
  to: LocaleCode;
  /** Optional hint, e.g. "job title in a CV", to improve terminology. */
  context?: string;
}

export interface TranslationSuggestion {
  text: string;
  providerId: string;
}

export interface TranslationProvider {
  readonly id: string;
  readonly displayName: string;
  isConfigured(): Promise<boolean>;
  translate(request: TranslationRequest): Promise<TranslationSuggestion>;
}
