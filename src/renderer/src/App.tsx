import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { HistoryButtons } from './editor/HistoryButtons';
import { ConfirmDialog } from './feedback/ConfirmDialog';
import { Notices } from './feedback/Notices';
import { ScreenBoundary } from './feedback/ScreenBoundary';
import { SaveIndicator } from './editor/SaveIndicator';
import { EditorScreen } from './screens/EditorScreen';
import { ExportScreen } from './screens/ExportScreen';
import { HomeScreen } from './screens/HomeScreen';
import { NoticeBanner } from './screens/NoticeBanner';
import { SettingsScreen } from './screens/SettingsScreen';
import { ThemesScreen } from './screens/ThemesScreen';
import { VariantsScreen } from './screens/VariantsScreen';
import { WelcomeScreen } from './screens/WelcomeScreen';
import { SCREEN_IDS, useNavigation } from './store/navigation';
import { useOutputSettings } from './store/output-settings';
import { useProjectStore } from './store/project-store';
import { adoptLegacyOutputSettings } from './store/variants';
import { useMilestones } from './readiness/milestones';
import { TourOffer } from './tour/TourOffer';
import { TourOverlay } from './tour/TourOverlay';
import { useTour } from './tour/tour-store';
import { startPreviewWindowSync, usePreviewWindow } from './preview/preview-window';
import { failedCallMessage } from './feedback/failed-call';
import { useFeedback } from './feedback/feedback-store';
import { versionNotice } from './feedback/version-notice';

export function App() {
  const { t } = useTranslation();
  const active = useNavigation((s) => s.screen);
  const go = useNavigation((s) => s.go);
  const phase = useProjectStore((s) => s.phase);

  useEffect(() => {
    void useProjectStore.getState().init();
    void useOutputSettings.getState().loadThemes();
    void useTour.getState().load();
    void useMilestones.getState().load();
    // File → Home and Help → Tutorial (native menu). Both need an open project.
    const stopCommands = window.cvApi.onAppCommand((command) => {
      // The manual needs no open CV.
      if (command === 'manual') {
        void window.cvApi.openManual().catch(() => undefined);
        return;
      }
      if (useProjectStore.getState().phase !== 'ready') return;
      if (command === 'home') useNavigation.getState().go('home');
      else if (command === 'tutorial') useTour.getState().start();
      else
        void usePreviewWindow
          .getState()
          .show(usePreviewWindow.getState().source)
          .catch(() => undefined);
    });
    // The preview window follows what the main window shows (ADR 0025).
    const stopPreviewSync = startPreviewWindowSync();
    // Edit → Undo / Redo (menu and its shortcuts) act on the project history.
    const stopHistory = window.cvApi.onHistoryCommand((command) => {
      // Not while a confirmation is open: the change it asks about was computed from the document as it is.
      if (useFeedback.getState().confirming) return;
      if (command === 'undo') useProjectStore.getState().undo();
      else useProjectStore.getState().redo();
    });
    // Ctrl/Cmd+Z, Ctrl+Y, Ctrl/Cmd+Shift+Z: handled here, also inside text fields, and marked handled so
    // neither the field's own undo nor the menu accelerator runs as well (that would undo twice).
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      const command =
        key === 'z' ? (e.shiftKey ? 'redo' : 'undo') : key === 'y' && !e.shiftKey ? 'redo' : null;
      if (!command || useFeedback.getState().confirming) return;
      e.preventDefault();
      e.stopPropagation();
      if (command === 'undo') useProjectStore.getState().undo();
      else useProjectStore.getState().redo();
    };
    window.addEventListener('keydown', onKey, { capture: true });
    // Save pending changes before the window closes.
    const stopFlush = window.cvApi.onFlushRequest(() => useProjectStore.getState().flush());
    return () => {
      window.removeEventListener('keydown', onKey, { capture: true });
      stopPreviewSync();
      stopHistory();
      stopCommands();
      stopFlush();
    };
  }, []);

  // A call to main that failed and that its screen did not handle is still said (ADR 0036, SA-20261223-30).
  useEffect(() => {
    const onRejection = (e: PromiseRejectionEvent) => {
      const message = failedCallMessage(e.reason);
      if (message === null) return;
      useFeedback.getState().notify({ kind: 'error', text: t('error.unexpected', { message }) });
    };
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, [t]);

  useEffect(() => {
    if (phase === 'ready') adoptLegacyOutputSettings();
  }, [phase]);

  // The first start of another version (ADR 0038): the CVs are still there. Said once, and until it is closed. Asked
  // as soon as the start has an outcome, and said only when that is the person's CV: after one that cannot be opened,
  // starting another CV must not end in "everything is as you left it".
  useEffect(() => {
    if (phase === 'loading') return;
    void window.cvApi
      .takeVersionChange()
      .then((answer) => {
        const text = phase === 'ready' ? versionNotice(answer, t) : null;
        if (text !== null) useFeedback.getState().notify({ kind: 'success', text, stays: true });
      })
      .catch(() => undefined);
  }, [phase, t]);

  // The first time a CV is open, offer the tour (once preferences are known).
  const tutorialDone = useTour((s) => s.tutorialDone);
  useEffect(() => {
    if (phase === 'ready' && tutorialDone === false) useTour.getState().offerIfNeeded();
  }, [phase, tutorialDone]);

  // The confirmation dialog and the notices serve every screen, the welcome screen included (ADR 0036).
  const feedback = (
    <>
      <ConfirmDialog />
      <Notices />
    </>
  );

  if (phase !== 'ready') {
    return (
      <>
        <WelcomeScreen />
        {feedback}
      </>
    );
  }

  return (
    <div className="app-shell">
      <nav className="app-nav" aria-label={t('nav.label')}>
        <div className="app-brand">
          <span className="app-brand__name">{t('app.name')}</span>
          <span className="app-brand__tagline">{t('app.tagline')}</span>
        </div>
        <ul className="app-nav__list">
          {SCREEN_IDS.map((screen) => (
            <li key={screen}>
              <button
                type="button"
                className="app-nav__item"
                aria-current={screen === active ? 'page' : undefined}
                data-testid={`nav-${screen}`}
                onClick={() => {
                  go(screen);
                }}
              >
                {t(`nav.${screen}`)}
              </button>
            </li>
          ))}
        </ul>
        <div className="app-nav__footer">
          <HistoryButtons />
          <SaveIndicator />
        </div>
      </nav>
      <main className="app-main" id="main" tabIndex={-1}>
        <h1 className="app-main__title">{t(`nav.${active}`)}</h1>
        <NoticeBanner />
        <ScreenBoundary key={active}>
          {active === 'home' ? (
            <HomeScreen />
          ) : active === 'editor' ? (
            <EditorScreen />
          ) : active === 'export' ? (
            <ExportScreen />
          ) : active === 'themes' ? (
            <ThemesScreen />
          ) : active === 'settings' ? (
            <SettingsScreen />
          ) : (
            <VariantsScreen />
          )}
        </ScreenBoundary>
      </main>
      <TourOffer />
      <TourOverlay />
      {feedback}
    </div>
  );
}
