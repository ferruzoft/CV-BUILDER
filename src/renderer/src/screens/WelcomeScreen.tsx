import { useTranslation } from 'react-i18next';
import { useProjectStore } from '../store/project-store';
import { InterfacePreferences } from '../settings/InterfacePreferences';
import { NoticeBanner } from './NoticeBanner';

/** First launch (no project yet) or a project that could not be opened. */
export function WelcomeScreen() {
  const { t } = useTranslation();
  const phase = useProjectStore((s) => s.phase);
  const seedCandidate = useProjectStore((s) => s.seedCandidate);
  const loadError = useProjectStore((s) => s.loadError);
  const importProject = useProjectStore((s) => s.importProject);
  const createEmpty = useProjectStore((s) => s.createEmpty);

  if (phase === 'loading') {
    return (
      <main className="welcome" aria-busy="true">
        <p>{t('welcome.loading')}</p>
      </main>
    );
  }

  return (
    <main className="welcome" data-testid="welcome">
      <div className="welcome__card">
        <h1>{phase === 'error' ? t('welcome.errorTitle') : t('welcome.title')}</h1>
        {phase === 'error' && loadError ? (
          <div className="notice notice--error" role="alert">
            <p>{t(`loadError.${loadError.reason}`)}</p>
            <p className="muted">{loadError.message}</p>
            <p>{t('welcome.errorHint')}</p>
          </div>
        ) : (
          <p>{t('welcome.intro')}</p>
        )}
        <NoticeBanner />
        <div className="welcome__actions">
          {seedCandidate && (
            <div className="welcome__option">
              <button
                type="button"
                className="button button--primary"
                data-testid="welcome-import-candidate"
                onClick={() => void importProject('seedCandidate')}
              >
                {t('welcome.importCandidate', { file: seedCandidate })}
              </button>
              <span className="muted">{t('welcome.candidateHint')}</span>
            </div>
          )}
          <div className="welcome__option">
            <button type="button" className="button" onClick={() => void importProject('dialog')}>
              {t('welcome.importFile')}
            </button>
            <span className="muted">{t('welcome.importFileHint')}</span>
          </div>
          <div className="welcome__option">
            <button
              type="button"
              className="button"
              data-testid="welcome-empty"
              onClick={() => void createEmpty()}
            >
              {t('welcome.startEmpty')}
            </button>
          </div>
        </div>
        <InterfacePreferences compact />
      </div>
    </main>
  );
}
