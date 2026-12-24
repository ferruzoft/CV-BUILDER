import { Component, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigation } from '../store/navigation';

interface Props {
  children: ReactNode;
}

/**
 * Keeps a screen that fails from taking the whole window with it: React removes everything above a failure that nobody
 * catches, and the person would find a blank window at every start (SA-20261223-25). The menu goes on working, so the
 * CV can be undone, restored from a backup or replaced.
 */
export class ScreenBoundary extends Component<Props, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <ScreenFailure
        onRetry={() => {
          this.setState({ failed: false });
        }}
      />
    );
  }
}

function ScreenFailure({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  const screen = useNavigation((s) => s.screen);
  const go = useNavigation((s) => s.go);
  return (
    <div className="notice notice--error" role="alert" data-testid="screen-failure">
      <p>
        <strong>{t('error.screen.title')}</strong>
      </p>
      <p>{t('error.screen.body')}</p>
      <div className="button-row">
        <button type="button" className="button" data-testid="screen-retry" onClick={onRetry}>
          {t('error.screen.retry')}
        </button>
        {screen !== 'settings' && (
          <button
            type="button"
            className="button"
            data-testid="screen-settings"
            onClick={() => {
              go('settings');
            }}
          >
            {t('error.screen.settings')}
          </button>
        )}
      </div>
    </div>
  );
}
