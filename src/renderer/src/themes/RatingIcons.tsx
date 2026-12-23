import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { LocalizedText } from '@core/i18n/locales';
import { textWithFallback } from '@core/i18n/locales';
import { UI_LANGUAGES } from '@shared/preferences';
import type { IconDetails } from '@shared/api';
import { useOutputSettings, type IconSummary } from '../store/output-settings';
import { useProjectStore } from '../store/project-store';
import { confirmAction, notifySuccess } from '../feedback/feedback-store';

/** A small picture of an icon; its path data passed the icon schema (only M/L/C/Z and numbers). */
export function IconPreview({ icon, size = 20 }: { icon: IconSummary; size?: number }) {
  return (
    <svg
      className="rating-icon-preview"
      viewBox={`0 0 ${String(icon.width)} 24`}
      height={size}
      width={(size * icon.width) / 24}
      aria-hidden="true"
      focusable="false"
    >
      {icon.shapes.map((s, i) => (
        <path key={i} d={s.d} fillRule={s.evenOdd ? 'evenodd' : 'nonzero'} />
      ))}
    </svg>
  );
}

type Draft = { mode: 'add' } | { mode: 'edit'; id: string };

/**
 * The user's rating icons (ADR 0024) for the `icon` rating style: choose the theme's icon, add one from a
 * single-colour SVG with its unit names per language, rename one, delete one nothing uses.
 */
export function RatingIcons({
  selected,
  onChoose,
}: {
  selected: string | undefined;
  onChoose: (id: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const ids = useId();
  const icons = useOutputSettings((s) => s.icons);
  const loadThemes = useOutputSettings((s) => s.loadThemes);
  const variants = useProjectStore((s) => s.document?.variants ?? []);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [details, setDetails] = useState<IconDetails>({ name: '', units: {} });
  const names = (list: LocalizedText[]) =>
    list.map((n) => `«${textWithFallback(n, i18n.language, 'en')}»`).join(', ');
  const current = icons.find((i) => i.id === selected);

  const open = (next: Draft) => {
    setMessage(null);
    setDraft(next);
    const icon = next.mode === 'edit' ? icons.find((i) => i.id === next.id) : undefined;
    setDetails(icon ? { name: icon.name, units: { ...icon.units } } : { name: '', units: {} });
  };

  const submit = async () => {
    if (!draft) return;
    setMessage(null);
    if (draft.mode === 'add') {
      const result = await window.cvApi.addIcon(details);
      if (result.status === 'cancelled') return;
      if (result.status === 'error') {
        const reason = t(`themes.icons.error.${result.reason}`);
        setMessage({
          kind: 'error',
          text: result.reason === 'invalid' ? `${reason} ${result.message}` : reason,
        });
        return;
      }
      await loadThemes();
      setDraft(null);
      setMessage({ kind: 'ok', text: t('themes.icons.added', { name: result.icon.name }) });
      onChoose(result.icon.id);
      return;
    }
    const result = await window.cvApi.updateIcon(draft.id, details);
    await loadThemes();
    if (result.status === 'saved') {
      setDraft(null);
      setMessage({ kind: 'ok', text: t('themes.icons.saved', { name: result.icon.name }) });
    } else {
      setMessage({
        kind: 'error',
        text:
          result.status === 'notFound' ? t('themes.icons.notFound', { name: details.name }) : result.message,
      });
    }
  };

  const remove = async (icon: IconSummary) => {
    setMessage(null);
    // Variants live in the project, themes in the list the renderer has; main checks themes again when deleting.
    const users = variants.filter((v) => v.ratingIcon === icon.id);
    if (users.length > 0) {
      setMessage({
        kind: 'error',
        text: t('themes.icons.inVariant', {
          name: icon.name,
          variants: users.map((v) => `«${v.name}»`).join(', '),
        }),
      });
      return;
    }
    // A theme that uses it: say so at once instead of asking first (main checks again when deleting).
    const themeUsers = useOutputSettings
      .getState()
      .themes.filter((th) => th.manifest.ratingIcon === icon.id)
      .map((th) => th.name);
    if (themeUsers.length > 0) {
      setMessage({
        kind: 'error',
        text: t('themes.icons.inUse', { name: icon.name, themes: names(themeUsers) }),
      });
      return;
    }
    const ok = await confirmAction({
      title: t('confirm.deleteIcon.title', { name: icon.name }),
      body: t('confirm.deleteIcon.body'),
      confirmLabel: t('confirm.delete'),
      tone: 'danger',
    });
    if (!ok) return;
    const result = await window.cvApi.deleteIcon(icon.id);
    if (result.status === 'inUse') {
      setMessage({
        kind: 'error',
        text: t('themes.icons.inUse', { name: icon.name, themes: names(result.themes) }),
      });
      return;
    }
    await loadThemes();
    if (result.status === 'deleted') notifySuccess(t('themes.icons.deleted', { name: icon.name }));
    else setMessage({ kind: 'error', text: t('themes.icons.notFound', { name: icon.name }) });
  };

  return (
    <div className="rating-icons" data-testid="rating-icons">
      {icons.length > 0 ? (
        <label className="field">
          <span className="field-label">{t('themes.icons.choose')}</span>
          <select
            data-testid="theme-rating-icon"
            value={current ? current.id : ''}
            onChange={(e) => {
              onChoose(e.target.value);
            }}
          >
            {!current && <option value="">—</option>}
            {icons.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p className="field-help">{t('themes.icons.none')}</p>
      )}
      {selected !== undefined && !current && icons.length > 0 && (
        <p className="field-help" data-testid="rating-icon-missing">
          {t('themes.icons.missing')}
        </p>
      )}
      {icons.length > 0 && (
        <ul className="user-fonts__list">
          {icons.map((icon) => (
            <li key={icon.id} data-testid="rating-icon" data-id={icon.id}>
              <span className="rating-icons__name">
                <IconPreview icon={icon} />
                {icon.name}
              </span>
              <span className="button-row">
                <button
                  type="button"
                  className="button button--small"
                  data-testid="icon-edit"
                  aria-label={t('themes.icons.edit', { name: icon.name })}
                  onClick={() => {
                    open({ mode: 'edit', id: icon.id });
                  }}
                >
                  {t('themes.icons.editShort')}
                </button>
                <button
                  type="button"
                  className="button button--small"
                  data-testid="icon-delete"
                  aria-label={t('themes.icons.delete', { name: icon.name })}
                  onClick={() => void remove(icon)}
                >
                  {t('themes.icons.deleteShort')}
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {draft === null ? (
        <div className="button-row">
          <button
            type="button"
            className="button button--small"
            data-testid="icons-add"
            onClick={() => {
              open({ mode: 'add' });
            }}
          >
            {t('themes.icons.add')}
          </button>
        </div>
      ) : (
        <form
          className="rating-icons__form"
          data-testid="icon-form"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          {draft.mode === 'add' && <p className="field-help">{t('themes.icons.requirements')}</p>}
          <label className="field">
            <span className="field-label">{t('themes.icons.name')}</span>
            <input
              data-testid="icon-name"
              required
              maxLength={60}
              value={details.name}
              onChange={(e) => {
                setDetails({ ...details, name: e.target.value });
              }}
            />
          </label>
          {UI_LANGUAGES.map((lang) => (
            <label className="field" key={lang}>
              <span className="field-label">
                {t('themes.icons.unit', { language: t(`languages.${lang}`) })}
              </span>
              <input
                data-testid={`icon-unit-${lang}`}
                maxLength={40}
                value={details.units[lang] ?? ''}
                aria-describedby={`${ids}-unit-hint`}
                onChange={(e) => {
                  setDetails({ ...details, units: { ...details.units, [lang]: e.target.value } });
                }}
              />
            </label>
          ))}
          <p className="field-help" id={`${ids}-unit-hint`}>
            {t('themes.icons.unitHint')}
          </p>
          <div className="button-row">
            <button type="submit" className="button button--small button--primary" data-testid="icon-submit">
              {draft.mode === 'add' ? t('themes.icons.chooseFile') : t('themes.icons.save')}
            </button>
            <button
              type="button"
              className="button button--small"
              onClick={() => {
                setDraft(null);
              }}
            >
              {t('themes.icons.cancel')}
            </button>
          </div>
        </form>
      )}
      {message && (
        <p
          className={message.kind === 'error' ? 'field-error' : 'notice'}
          role={message.kind === 'error' ? 'alert' : 'status'}
          data-testid="icons-result"
          data-kind={message.kind}
        >
          {message.text}
        </p>
      )}
    </div>
  );
}
