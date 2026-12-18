import { useTranslation } from 'react-i18next';
import { textWithFallback, type LocalizedText } from '@core/i18n/locales';
import { useProjectStore } from '../store/project-store';

/**
 * Field labels and section titles are CV content (they can appear in exports, e.g. "Stack:"),
 * but in the editor we show them in the UI language when available.
 */
export function useLabel(): (value: LocalizedText | undefined) => string {
  const { i18n } = useTranslation();
  const defaultLocale = useProjectStore((s) => s.document?.locales.default);
  return (value) => textWithFallback(value, i18n.language, defaultLocale);
}
