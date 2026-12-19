import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HistoryButtons } from './editor/HistoryButtons';
import { SaveIndicator } from './editor/SaveIndicator';
import { EditorScreen } from './screens/EditorScreen';
import { ExportScreen } from './screens/ExportScreen';
import { NoticeBanner } from './screens/NoticeBanner';
import { SettingsScreen } from './screens/SettingsScreen';
import { ThemesScreen } from './screens/ThemesScreen';
import { VariantsScreen } from './screens/VariantsScreen';
import { WelcomeScreen } from './screens/WelcomeScreen';
import { useOutputSettings } from './store/output-settings';
import { useProjectStore } from './store/project-store';
import { adoptLegacyOutputSettings } from './store/variants';

const SCREENS = [
  { id: 'editor' },
  { id: 'variants' },
  { id: 'themes' },
  { id: 'export' },
  { id: 'settings' },
] as const;

type ScreenId = (typeof SCREENS)[number]['id'];

export function App() {
  const { t } = useTranslation();
  const [active, setActive] = useState<ScreenId>('editor');
  const phase = useProjectStore((s) => s.phase);

  useEffect(() => {
    void useProjectStore.getState().init();
    void useOutputSettings.getState().loadThemes();
    // Edit → Undo / Redo (menu and its shortcuts) act on the project history.
    const stopHistory = window.cvApi.onHistoryCommand((command) => {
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
      if (!command) return;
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
      stopHistory();
      stopFlush();
    };
  }, []);

  useEffect(() => {
    if (phase === 'ready') adoptLegacyOutputSettings();
  }, [phase]);

  if (phase !== 'ready') return <WelcomeScreen />;

  const current = SCREENS.find((s) => s.id === active) ?? SCREENS[0];

  return (
    <div className="app-shell">
      <nav className="app-nav" aria-label={t('nav.label')}>
        <div className="app-brand">
          <span className="app-brand__name">{t('app.name')}</span>
          <span className="app-brand__tagline">{t('app.tagline')}</span>
        </div>
        <ul className="app-nav__list">
          {SCREENS.map((screen) => (
            <li key={screen.id}>
              <button
                type="button"
                className="app-nav__item"
                aria-current={screen.id === active ? 'page' : undefined}
                data-testid={`nav-${screen.id}`}
                onClick={() => {
                  setActive(screen.id);
                }}
              >
                {t(`nav.${screen.id}`)}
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
        <h1 className="app-main__title">{t(`nav.${current.id}`)}</h1>
        <NoticeBanner />
        {current.id === 'editor' ? (
          <EditorScreen />
        ) : current.id === 'export' ? (
          <ExportScreen />
        ) : current.id === 'themes' ? (
          <ThemesScreen />
        ) : current.id === 'settings' ? (
          <SettingsScreen />
        ) : (
          <VariantsScreen />
        )}
      </main>
    </div>
  );
}
