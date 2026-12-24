import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useProjectStore } from '../store/project-store';
import { ImportProblemList } from '../import/ImportProblemList';
import { useTour } from '../tour/tour-store';
import { InterfacePreferences } from '../settings/InterfacePreferences';
import { StarterKitLink } from '../settings/StarterKitLink';
import { ManualButton } from '../manual/ManualButton';
import { NoticeBanner } from './NoticeBanner';

/** First launch (no project yet) or a project that could not be opened. */
export function WelcomeScreen() {
  const { t } = useTranslation();
  const phase = useProjectStore((s) => s.phase);
  const seedCandidate = useProjectStore((s) => s.seedCandidate);
  const loadError = useProjectStore((s) => s.loadError);
  const importProject = useProjectStore((s) => s.importProject);
  const createEmpty = useProjectStore((s) => s.createEmpty);
  const tutorialDone = useTour((s) => s.tutorialDone);
  const [setupSeen, setSetupSeen] = useState(false);
  // First run (ADR 0019): step 1 chooses the interface language and appearance, step 2 how to begin.
  const firstRun = phase === 'welcome' && tutorialDone === false;

  if (phase === 'loading') {
    return (
      <main className="welcome" aria-busy="true">
        <p>{t('welcome.loading')}</p>
      </main>
    );
  }

  if (firstRun && !setupSeen) {
    return (
      <main className="welcome" data-testid="welcome-setup">
        <div className="welcome__card">
          <p className="muted welcome__step">{t('welcome.step', { current: 1, total: 2 })}</p>
          <h1>{t('welcome.title')}</h1>
          <p>{t('welcome.setupIntro')}</p>
          <InterfacePreferences />
          <div className="welcome__actions">
            <button
              type="button"
              className="button button--primary"
              data-testid="welcome-setup-continue"
              onClick={() => {
                setSetupSeen(true);
              }}
            >
              {t('welcome.setupContinue')}
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="welcome" data-testid="welcome">
      <div className="welcome__card">
        {firstRun && <p className="muted welcome__step">{t('welcome.step', { current: 2, total: 2 })}</p>}
        <h1>{phase === 'error' ? t('welcome.errorTitle') : t('welcome.title')}</h1>
        {phase === 'error' && loadError ? (
          <>
            <div className="notice notice--error" role="alert">
              <p>{t(`loadError.${loadError.reason}`)}</p>
              {loadError.problems.length === 0 && <p className="muted">{loadError.message}</p>}
              <p>{t('welcome.errorHint')}</p>
            </div>
            <ImportProblemList failure={loadError} title={t(`loadError.${loadError.reason}`)} />
          </>
        ) : (
          <p>{t('welcome.intro')}</p>
        )}
        <p>
          <ManualButton testId="welcome-manual" variant="link" />
        </p>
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
            <button
              type="button"
              className="button"
              data-testid="welcome-import-file"
              onClick={() => void importProject('dialog')}
            >
              {t('welcome.importFile')}
            </button>
            <span className="muted">{t('welcome.importFileHint')}</span>
            <StarterKitLink />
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
