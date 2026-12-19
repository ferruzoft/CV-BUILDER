import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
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
    // Save pending changes before the window closes.
    return window.cvApi.onFlushRequest(() => useProjectStore.getState().flush());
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
