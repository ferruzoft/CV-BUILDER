import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SettingsScreen } from './screens/SettingsScreen';
import { PlaceholderScreen } from './screens/PlaceholderScreen';

const SCREENS = [
  { id: 'editor', phase: 1 },
  { id: 'variants', phase: 5 },
  { id: 'themes', phase: 3 },
  { id: 'export', phase: 2 },
  { id: 'settings', phase: 0 },
] as const;

type ScreenId = (typeof SCREENS)[number]['id'];

export function App() {
  const { t } = useTranslation();
  const [active, setActive] = useState<ScreenId>('editor');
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
      </nav>
      <main className="app-main" id="main" tabIndex={-1}>
        <h1 className="app-main__title">{t(`nav.${current.id}`)}</h1>
        {current.id === 'settings' ? <SettingsScreen /> : <PlaceholderScreen phase={current.phase} />}
      </main>
    </div>
  );
}
