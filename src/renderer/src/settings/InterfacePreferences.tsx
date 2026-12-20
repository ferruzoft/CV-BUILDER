import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { APPEARANCES, type Appearance } from '@shared/preferences';
import { changeUiLanguage, isUiLanguage, UI_LANGUAGES } from '../i18n';

/**
 * Interface language and appearance (System / Light / Dark). Both apply at once and are kept by main
 * (ADR 0018). Shown on the welcome screen and in Settings.
 */
export function InterfacePreferences({ compact = false }: { compact?: boolean }) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const [appearance, setAppearance] = useState<Appearance | null>(null);

  useEffect(() => {
    let cancelled = false;
    void window.cvApi.getPreferences().then((prefs) => {
      if (!cancelled) setAppearance(prefs.appearance);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const chooseAppearance = (value: Appearance) => {
    setAppearance(value);
    window.cvApi
      .setPreferences({ appearance: value })
      .then((prefs) => {
        setAppearance(prefs.appearance);
      })
      // Not saved, so not applied either: show the appearance actually in use.
      .catch(() =>
        window.cvApi.getPreferences().then((prefs) => {
          setAppearance(prefs.appearance);
        }),
      )
      .catch(() => undefined);
  };

  return (
    <div className={compact ? 'interface-prefs interface-prefs--compact' : 'interface-prefs'}>
      <div className="field">
        <label htmlFor={`${id}-language`} className="field-label">
          {t('settings.uiLanguage')}
        </label>
        <select
          id={`${id}-language`}
          data-testid="ui-language"
          value={i18n.language}
          onChange={(event) => {
            const value = event.target.value;
            if (isUiLanguage(value)) void changeUiLanguage(value);
          }}
        >
          {UI_LANGUAGES.map((lng) => (
            <option key={lng} value={lng}>
              {t(`languages.${lng}`)}
            </option>
          ))}
        </select>
      </div>
      <fieldset className="field" aria-describedby={compact ? undefined : `${id}-hint`}>
        <legend className="field-label">{t('settings.appearance')}</legend>
        <div className="segmented" data-testid="appearance">
          {APPEARANCES.map((value) => (
            <label key={value} className="segmented__option">
              <input
                type="radio"
                name={`${id}-appearance`}
                value={value}
                data-testid={`appearance-${value}`}
                checked={appearance === value}
                disabled={appearance === null}
                onChange={() => {
                  chooseAppearance(value);
                }}
              />
              <span>{t(`appearance.${value}`)}</span>
            </label>
          ))}
        </div>
        {!compact && (
          <p id={`${id}-hint`} className="muted">
            {t('settings.appearanceHint')}
          </p>
        )}
      </fieldset>
    </div>
  );
}
