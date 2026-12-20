import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CvApi } from '@shared/api';
import { changeUiLanguage, isUiLanguage, UI_LANGUAGES } from '../i18n';
import { BackupsCard, ProjectZipCard } from '../settings/DataCards';
import { useProjectStore } from '../store/project-store';

type AppInfo = Awaited<ReturnType<CvApi['getAppInfo']>>;
type Legal = Awaited<ReturnType<CvApi['getLegal']>>;

export function SettingsScreen() {
  const { t, i18n } = useTranslation();
  const selectId = useId();
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [legal, setLegal] = useState<Legal | null>(null);
  const importProject = useProjectStore((s) => s.importProject);

  useEffect(() => {
    let cancelled = false;
    void window.cvApi.getAppInfo().then((result) => {
      if (!cancelled) setInfo(result);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="settings">
      <section className="card">
        <label htmlFor={selectId} className="field-label">
          {t('settings.uiLanguage')}
        </label>
        <select
          id={selectId}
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
      </section>

      <section className="card" aria-labelledby={`${selectId}-data`}>
        <h2 id={`${selectId}-data`}>{t('settings.data')}</h2>
        <p className="muted">{t('settings.dataHint')}</p>
        <div className="button-row">
          <button type="button" className="button" onClick={() => void window.cvApi.revealDataFolder()}>
            {t('settings.openDataFolder')}
          </button>
          <button type="button" className="button" onClick={() => void importProject('dialog')}>
            {t('settings.importAnother')}
          </button>
        </div>
      </section>

      <ProjectZipCard />
      <BackupsCard />

      <section className="card" aria-labelledby={`${selectId}-about`}>
        <h2 id={`${selectId}-about`}>{t('settings.about')}</h2>
        {info && (
          <>
            <p data-testid="app-version">{t('settings.version', { version: info.version })}</p>
            <p className="muted">
              {t('settings.runtime', { electron: info.electron, chrome: info.chrome, node: info.node })}
            </p>
          </>
        )}
        <p data-testid="app-license">{t('settings.license')}</p>
        <details
          data-testid="about-legal"
          onToggle={(event) => {
            if (event.currentTarget.open && legal === null) {
              void window.cvApi
                .getLegal()
                .then(setLegal)
                .catch(() => {
                  setLegal({ license: null, notices: null });
                });
            }
          }}
        >
          <summary>{t('settings.legal')}</summary>
          {legal === null ? (
            <p className="muted">{t('settings.legalLoading')}</p>
          ) : legal.license === null && legal.notices === null ? (
            <p className="muted">{t('settings.legalMissing')}</p>
          ) : (
            <pre className="legal-text" data-testid="legal-text" tabIndex={0}>
              {[legal.license, legal.notices].filter((text) => text !== null).join('\n\n')}
            </pre>
          )}
        </details>
      </section>
    </div>
  );
}
