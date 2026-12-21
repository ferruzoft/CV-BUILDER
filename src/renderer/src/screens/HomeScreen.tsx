import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { InterfacePreferences } from '../settings/InterfacePreferences';
import { StarterKitLink } from '../settings/StarterKitLink';
import { ManualButton } from '../manual/ManualButton';
import { ReadinessRing } from '../readiness/ReadinessRing';
import { useNavigation } from '../store/navigation';
import { useProjectStore } from '../store/project-store';
import { useTour } from '../tour/tour-store';

type Replace = 'import' | 'empty';

/**
 * Home, reachable at any time from the navigation and File → Home (backlog item 9): continue with the open CV,
 * start from another one (after a confirmation: the current one is backed up first), the interface
 * preferences and the tutorial.
 */
export function HomeScreen() {
  const { t } = useTranslation();
  const ids = useId();
  const doc = useProjectStore((s) => s.document);
  const importProject = useProjectStore((s) => s.importProject);
  const createEmpty = useProjectStore((s) => s.createEmpty);
  const go = useNavigation((s) => s.go);
  const startTour = useTour((s) => s.start);
  const [pending, setPending] = useState<Replace | null>(null);

  const name = doc?.profile.name.trim() ?? '';
  const items = doc?.sections.reduce((n, s) => n + s.items.length, 0) ?? 0;

  const confirm = () => {
    const action = pending;
    setPending(null);
    if (action === null) return;
    const before = useProjectStore.getState().document;
    // Open the editor only when a project really replaced this one (the file dialog can be cancelled).
    const done = () => {
      if (useProjectStore.getState().document !== before) go('editor');
    };
    void (action === 'import' ? importProject('dialog') : createEmpty()).then(done);
  };

  return (
    <div className="home">
      <section className="card" aria-labelledby={`${ids}-current`}>
        <h2 id={`${ids}-current`}>{t('home.current')}</h2>
        <p data-testid="home-summary">
          <strong>{name === '' ? t('home.unnamed') : name}</strong>
          {' · '}
          {t('home.summary', { sections: doc?.sections.length ?? 0, items })}
        </p>
        <ReadinessRing printIfStale />
        <div className="button-row">
          <button
            type="button"
            className="button button--primary"
            data-testid="home-continue"
            onClick={() => {
              go('editor');
            }}
          >
            {t('home.continue')}
          </button>
          <ManualButton testId="home-manual" />
        </div>
      </section>

      <section className="card" aria-labelledby={`${ids}-other`}>
        <h2 id={`${ids}-other`}>{t('home.other')}</h2>
        <p className="muted">{t('home.otherHint')}</p>
        <p>
          <StarterKitLink />
        </p>
        <div className="button-row">
          <button
            type="button"
            className="button"
            data-testid="home-import"
            onClick={() => {
              setPending('import');
            }}
          >
            {t('welcome.importFile')}
          </button>
          <button
            type="button"
            className="button"
            data-testid="home-empty"
            onClick={() => {
              setPending('empty');
            }}
          >
            {t('welcome.startEmpty')}
          </button>
        </div>
        {pending !== null && (
          <div
            className="notice impact impact--danger"
            role="alertdialog"
            aria-labelledby={`${ids}-confirm`}
            data-testid="home-replace-confirm"
          >
            <p id={`${ids}-confirm`}>
              <strong>{t('home.replaceTitle')}</strong>
            </p>
            <p>{t(pending === 'import' ? 'home.replaceImport' : 'home.replaceEmpty')}</p>
            <div className="button-row">
              <button
                type="button"
                className="button button--small button--danger"
                data-testid="home-replace-yes"
                onClick={confirm}
              >
                {t(pending === 'import' ? 'home.chooseFile' : 'home.startEmptyConfirm')}
              </button>
              <button
                type="button"
                className="button button--small"
                data-testid="home-replace-no"
                onClick={() => {
                  setPending(null);
                }}
              >
                {t('structure.cancel')}
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="card" aria-labelledby={`${ids}-interface`}>
        <h2 id={`${ids}-interface`}>{t('settings.interface')}</h2>
        <InterfacePreferences />
      </section>

      <section className="card" aria-labelledby={`${ids}-tutorial`}>
        <h2 id={`${ids}-tutorial`}>{t('home.tutorial')}</h2>
        <p className="muted">{t('home.tutorialHint')}</p>
        <button type="button" className="button" data-testid="home-tutorial" onClick={startTour}>
          {t('home.tutorialStart')}
        </button>
      </section>
    </div>
  );
}
