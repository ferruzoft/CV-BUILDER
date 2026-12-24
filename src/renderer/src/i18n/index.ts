import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { isUiLanguage, UI_LANGUAGES, type UiLanguage } from '@shared/preferences';
import en from './locales/en.json';
import es from './locales/es.json';
import pt from './locales/pt.json';

export { isUiLanguage, UI_LANGUAGES, type UiLanguage };

/** Where the language lived before main owned the preferences (ADR 0018); read once, then removed. */
const LEGACY_STORAGE_KEY = 'cv-builder.uiLanguage';

function systemLanguage(): UiLanguage {
  const system = navigator.language.slice(0, 2);
  return isUiLanguage(system) ? system : 'es';
}

/**
 * The chosen language (main's preferences), else a pre-0018 choice from localStorage, else the system's.
 * Never throws: the first render must not depend on the preferences file being readable or writable.
 */
async function initialLanguage(): Promise<UiLanguage> {
  // The preview and manual windows have no app bridge: they start in the system language and take the one
  // main gives them.
  if (!('cvApi' in window)) return systemLanguage();
  const stored = window.localStorage.getItem(LEGACY_STORAGE_KEY);
  const legacy = isUiLanguage(stored) ? stored : null;
  try {
    const { language } = await window.cvApi.getPreferences();
    if (language !== null) {
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
      return language;
    }
    if (legacy !== null) {
      await window.cvApi.setPreferences({ language: legacy });
      window.localStorage.removeItem(LEGACY_STORAGE_KEY); // only once it is saved in main
    }
  } catch {
    // Preferences unavailable: use what is known; nothing is lost.
  }
  return legacy ?? systemLanguage();
}

export async function initI18n(): Promise<void> {
  const lng = await initialLanguage();
  await i18next.use(initReactI18next).init({
    resources: { es: { translation: es }, pt: { translation: pt }, en: { translation: en } },
    lng,
    fallbackLng: 'es',
    interpolation: { escapeValue: false },
  });
  // Numbers as in Mexico (10,900 and 5.1), like the texts: `es` alone writes them as in Spain.
  i18next.services.formatter?.addCached('number', (language, options: Intl.NumberFormatOptions) => {
    const numbers = new Intl.NumberFormat(language === 'es' ? 'es-MX' : language, options);
    return (value: number) => numbers.format(value);
  });
  document.documentElement.lang = lng;
}

/** Shows the interface in `lng` without saving it (the preview window follows the main window's choice). */
export async function applyUiLanguage(lng: UiLanguage): Promise<void> {
  if (i18next.language === lng) return;
  await i18next.changeLanguage(lng);
  document.documentElement.lang = lng;
}

/** Applies at once; saving is best effort (if it fails, the choice lasts until the app closes). */
export async function changeUiLanguage(lng: UiLanguage): Promise<void> {
  await i18next.changeLanguage(lng);
  document.documentElement.lang = lng;
  await window.cvApi.setPreferences({ language: lng }).catch(() => undefined);
}
