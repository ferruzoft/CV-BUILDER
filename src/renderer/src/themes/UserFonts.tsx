import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { LocalizedText } from '@core/i18n/locales';
import { textWithFallback } from '@core/i18n/locales';
import { useOutputSettings } from '../store/output-settings';
import { confirmAction, notifySuccess } from '../feedback/feedback-store';
import { sameFamily } from '@core/themes/fonts';

/**
 * The user's own fonts (ADR 0022): add a family (1–4 TrueType files) and delete one no theme uses. A font
 * just added is chosen for the theme being edited, so its effect shows at once in the preview.
 */
export function UserFonts({ onAdded }: { onAdded: (family: string) => void }) {
  const { t, i18n } = useTranslation();
  const fonts = useOutputSettings((s) => s.fonts).filter((f) => f.source === 'user');
  const loadThemes = useOutputSettings((s) => s.loadThemes);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const names = (list: LocalizedText[]) =>
    list.map((n) => `«${textWithFallback(n, i18n.language, 'en')}»`).join(', ');

  const add = async () => {
    setMessage(null);
    const result = await window.cvApi.addFont();
    if (result.status === 'cancelled') return;
    if (result.status === 'error') {
      const reason = t(`themes.fonts.error.${result.reason}`);
      const detail = result.detail?.length ? ` ${result.detail.join(' ')}` : '';
      setMessage({ kind: 'error', text: `${reason}${detail}` });
      return;
    }
    await loadThemes();
    const styles = result.styles.map((s) => t(`themes.fonts.style.${s}`)).join(', ');
    setMessage({ kind: 'ok', text: t('themes.fonts.added', { family: result.family, styles }) });
    onAdded(result.family);
  };

  const remove = async (family: string) => {
    setMessage(null);
    // In use: say so at once instead of asking first (main checks again when deleting).
    const users = useOutputSettings
      .getState()
      .themes.filter((th) => sameFamily(th.manifest.font, family))
      .map((th) => th.name);
    if (users.length > 0) {
      setMessage({ kind: 'error', text: t('themes.fonts.inUse', { family, themes: names(users) }) });
      return;
    }
    const ok = await confirmAction({
      title: t('confirm.deleteFont.title', { family }),
      body: t('confirm.deleteFont.body'),
      confirmLabel: t('confirm.delete'),
      tone: 'danger',
    });
    if (!ok) return;
    const result = await window.cvApi.deleteFont(family);
    if (result.status === 'inUse') {
      setMessage({ kind: 'error', text: t('themes.fonts.inUse', { family, themes: names(result.themes) }) });
      return;
    }
    await loadThemes();
    if (result.status === 'deleted') notifySuccess(t('themes.fonts.deleted', { family }));
    else setMessage({ kind: 'error', text: t('themes.fonts.notFound', { family }) });
  };

  return (
    <div className="user-fonts" data-testid="user-fonts">
      <div className="button-row">
        <button
          type="button"
          className="button button--small"
          data-testid="fonts-add"
          onClick={() => void add()}
        >
          {t('themes.fonts.add')}
        </button>
      </div>
      <p className="field-help">{t('themes.fonts.requirements')}</p>
      {fonts.length > 0 && (
        <ul className="user-fonts__list">
          {fonts.map((f) => (
            <li key={f.family} data-testid="user-font" data-family={f.family}>
              <span>{f.family}</span>
              <button
                type="button"
                className="button button--small"
                data-testid="font-delete"
                aria-label={t('themes.fonts.delete', { family: f.family })}
                onClick={() => void remove(f.family)}
              >
                {t('themes.fonts.deleteShort')}
              </button>
            </li>
          ))}
        </ul>
      )}
      {message && (
        <p
          className={message.kind === 'error' ? 'field-error' : 'notice'}
          role={message.kind === 'error' ? 'alert' : 'status'}
          data-testid="fonts-result"
          data-kind={message.kind}
        >
          {message.text}
        </p>
      )}
    </div>
  );
}
