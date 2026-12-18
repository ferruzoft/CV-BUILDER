import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import es from './locales/es.json';
import pt from './locales/pt.json';

/** Languages of the app INTERFACE. Not to be confused with CV content locales. */
export const UI_LANGUAGES = ['es', 'pt', 'en'] as const;
export type UiLanguage = (typeof UI_LANGUAGES)[number];

const STORAGE_KEY = 'cv-builder.uiLanguage';

export function isUiLanguage(value: unknown): value is UiLanguage {
  return typeof value === 'string' && (UI_LANGUAGES as readonly string[]).includes(value);
}

function detectInitialLanguage(): UiLanguage {
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (isUiLanguage(stored)) return stored;
  const system = navigator.language.slice(0, 2);
  return isUiLanguage(system) ? system : 'es';
}

export async function initI18n(): Promise<void> {
  const lng = detectInitialLanguage();
  await i18next.use(initReactI18next).init({
    resources: { es: { translation: es }, pt: { translation: pt }, en: { translation: en } },
    lng,
    fallbackLng: 'es',
    interpolation: { escapeValue: false },
  });
  document.documentElement.lang = lng;
}

export async function changeUiLanguage(lng: UiLanguage): Promise<void> {
  await i18next.changeLanguage(lng);
  window.localStorage.setItem(STORAGE_KEY, lng);
  document.documentElement.lang = lng;
}
