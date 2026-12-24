import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { textWithFallback } from '@core/i18n/locales';
import { themeContrastIssues } from '@core/themes/contrast';
import {
  applyThemePatch,
  COLOR_KEYS,
  type ColorKey,
  type ThemeManifest,
  type ThemePatch,
} from '@core/themes/manifest';
import {
  DEFAULT_THEME_ID,
  PAGE_SIZES,
  RATING_STYLES,
  type PageSize,
  type RatingStyle,
} from '@core/variants/schema';
import { UserFonts } from '../themes/UserFonts';
import { RatingIcons } from '../themes/RatingIcons';
import { PreviewPane } from '../preview/PreviewPane';
import { draftFor, mergePatch, useOutputSettings } from '../store/output-settings';
import { editActiveVariant, useActiveVariant } from '../store/variants';
import { replaceVariantTheme } from '@core/variants/operations';
import { useProjectStore } from '../store/project-store';
import { HelpTip } from '../help/HelpTip';
import { FOLLOW_ACTIVE } from '../preview/preview-window';
import { confirmAction, notifySuccess } from '../feedback/feedback-store';

type Margin = 'top' | 'right' | 'bottom' | 'left';

export function ThemesScreen() {
  const { t, i18n } = useTranslation();
  const ids = useId();
  const settings = useOutputSettings();
  const editLocale = useProjectStore((s) => s.editLocale);
  const variant = useActiveVariant();
  const themeId = variant?.themeId ?? '';
  // A variant whose theme no longer exists is printed with the default theme (as main does).
  const selected =
    settings.themes.find((th) => th.id === themeId) ??
    settings.themes.find((th) => th.id === DEFAULT_THEME_ID) ??
    settings.themes[0];
  const patch = selected ? draftFor(settings.draft, selected.id) : undefined;
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  /** Result of importing a theme, shown under the list. */
  const [listMessage, setListMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const importTheme = async () => {
    setListMessage(null);
    const result = await window.cvApi.importTheme();
    if (result.status === 'cancelled') return;
    if (result.status === 'error') {
      // The reason in the interface language; the technical detail only where it helps (an invalid manifest).
      const reason = t(`themes.importErrorReason.${result.reason}`);
      setListMessage({
        kind: 'error',
        text:
          result.reason === 'invalid'
            ? `${reason} ${result.message}`
            : result.reason === 'fontUnavailable'
              ? `${reason} ${result.font ?? ''}`
              : reason,
      });
      return;
    }
    await settings.loadThemes();
    const importedName = name(result.name);
    const text =
      result.renamedFrom === null
        ? t('themes.imported', { name: importedName })
        : t('themes.importedRenamed', { name: importedName, id: result.renamedFrom });
    const font =
      result.fontAdded === null ? '' : ` ${t('themes.importedFont', { family: result.fontAdded })}`;
    const icon = result.iconAdded === null ? '' : ` ${t('themes.importedIcon')}`;
    setListMessage({ kind: 'ok', text: `${text}${font}${icon}` });
  };
  const [naming, setNaming] = useState(false);

  const effective: ThemeManifest | null = useMemo(() => {
    if (!selected) return null;
    try {
      return applyThemePatch(selected.manifest, patch ?? {});
    } catch {
      return selected.manifest;
    }
  }, [selected, patch]);

  if (!selected || !effective) return <p className="muted">{t('themes.loading')}</p>;
  const name = (n: Record<string, string>) => textWithFallback(n, i18n.language, 'en');
  const issues = themeContrastIssues(effective);
  const sidebar = effective.layout === 'sidebar-left' || effective.layout === 'sidebar-right';

  /** Validates the change against the theme schema before putting it in the draft. */
  const change = (p: ThemePatch) => {
    try {
      applyThemePatch(selected.manifest, mergePatch(patch ?? {}, p));
      setError(null);
      setStatus(null);
      settings.editDraft(selected.id, p);
    } catch {
      setError(t('themes.invalidValue'));
    }
  };
  const num = (value: string): number | null => {
    const n = Number(value);
    return value.trim() === '' || !Number.isFinite(n) ? null : n;
  };

  const save = async (mode: 'update' | 'new') => {
    const result = await settings.saveTheme(selected.id, mode, mode === 'new' ? newName : undefined);
    if (result.status === 'saved') {
      const savedId = result.themeId;
      editActiveVariant((v) => ({ ...v, themeId: savedId }));
      setNaming(false);
      setNewName('');
      setStatus(t('themes.saved'));
    } else {
      setError(result.message);
    }
  };

  return (
    <div className="themes">
      <aside className="themes__list" aria-labelledby={`${ids}-list`}>
        <h2 id={`${ids}-list`}>{t('themes.available')}</h2>
        <div className="button-row">
          <button
            type="button"
            className="button button--small"
            data-testid="themes-import"
            onClick={() => void importTheme()}
          >
            {t('themes.import')}
          </button>
          <button
            type="button"
            className="button button--small"
            onClick={() => void window.cvApi.openThemesFolder()}
          >
            {t('themes.openFolder')}
          </button>
        </div>
        <p className="field-help">{t('themes.folderHint')}</p>
        {listMessage && (
          <p
            className={listMessage.kind === 'error' ? 'field-error' : 'notice'}
            role={listMessage.kind === 'error' ? 'alert' : 'status'}
            data-testid="themes-import-result"
            data-kind={listMessage.kind}
          >
            {listMessage.text}
          </p>
        )}
        <div role="radiogroup" aria-labelledby={`${ids}-list`} className="theme-cards">
          {settings.themes.map((th) => (
            <label
              key={th.id}
              className={`theme-card${th.id === selected.id ? ' theme-card--selected' : ''}`}
            >
              <input
                type="radio"
                name={`${ids}-theme`}
                value={th.id}
                data-testid={`theme-${th.id}`}
                checked={th.id === selected.id}
                onChange={() => {
                  editActiveVariant((v) => ({ ...v, themeId: th.id }));
                  setError(null);
                  setStatus(null);
                }}
              />
              <span className="theme-card__body">
                <span className="theme-card__name">{name(th.name)}</span>
                {th.description && <span className="theme-card__desc">{name(th.description)}</span>}
                <span className="theme-card__tags">
                  <span className="badge">{t(`themes.source.${th.source}`)}</span>
                  <span className="badge">{t(`themes.layout.${th.layout}`)}</span>
                  {settings.draft?.themeId === th.id && (
                    <span className="badge badge--warning">{t('themes.unsaved')}</span>
                  )}
                </span>
              </span>
            </label>
          ))}
        </div>
        {settings.themeErrors.length > 0 && (
          <div className="notice notice--error" role="alert">
            <p>{t('themes.loadErrors')}</p>
            <ul>
              {settings.themeErrors.map((e) => (
                <li key={e.folder}>
                  <code>{e.folder}</code>: {e.message}
                </li>
              ))}
            </ul>
          </div>
        )}
      </aside>

      <section className="themes__editor" aria-labelledby={`${ids}-editor`} data-testid="theme-editor">
        <h2 id={`${ids}-editor`}>{t('themes.customize', { name: name(selected.name) })}</h2>
        {selected.source === 'builtin' && <p className="muted">{t('themes.builtinHint')}</p>}

        <fieldset className="card">
          <legend>{t('themes.typography')}</legend>
          <div className="field-row field-row--3">
            <label className="field">
              <span className="field-label">{t('themes.font')}</span>
              <select
                data-testid="theme-font"
                value={effective.font}
                onChange={(e) => {
                  change({ font: e.target.value });
                }}
              >
                {settings.fonts.map((f) => (
                  <option key={f.family} value={f.family}>
                    {f.family}
                    {f.metricCompatibleWith ? ` (≈ ${f.metricCompatibleWith})` : ''}
                    {f.source === 'user' ? ` — ${t('themes.fonts.yours')}` : ''}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="field-label">{t('themes.fontSize')}</span>
              <input
                type="number"
                min={7}
                max={16}
                step={0.5}
                data-testid="theme-font-size"
                value={effective.tokens.fontSize}
                onChange={(e) => {
                  const v = num(e.target.value);
                  if (v !== null) change({ tokens: { fontSize: v } });
                }}
              />
            </label>
            <label className="field">
              <span className="field-label">{t('themes.lineHeight')}</span>
              <input
                type="number"
                min={1}
                max={2}
                step={0.05}
                value={effective.tokens.lineHeight}
                onChange={(e) => {
                  const v = num(e.target.value);
                  if (v !== null) change({ tokens: { lineHeight: v } });
                }}
              />
            </label>
          </div>
          <p className="field-help">
            <HelpTip topic="fonts" term={t('themes.font')} />{' '}
            {settings.fonts.find((f) => f.family === effective.font)?.license}
          </p>
          <UserFonts
            onAdded={(family) => {
              change({ font: family });
            }}
          />
          <label className="field">
            <span className="field-label">{t('themes.ratingStyle')}</span>
            <select
              data-testid="theme-rating-style"
              value={effective.ratingStyle}
              onChange={(e) => {
                const style = e.target.value as RatingStyle;
                // The icon style starts with the first icon, so the preview shows it at once.
                const first = settings.icons[0];
                change(
                  style === 'icon' && effective.ratingIcon === undefined && first
                    ? { ratingStyle: style, ratingIcon: first.id }
                    : { ratingStyle: style },
                );
              }}
            >
              {RATING_STYLES.map((r) => (
                <option key={r} value={r}>
                  {t(`themes.rating.${r}`)}
                </option>
              ))}
            </select>
          </label>
          {effective.ratingStyle === 'icon' && (
            <RatingIcons
              selected={effective.ratingIcon}
              onChoose={(id) => {
                change({ ratingIcon: id });
              }}
            />
          )}
        </fieldset>

        <fieldset className="card">
          <legend>{t('themes.colors')}</legend>
          <div className="color-grid">
            {COLOR_KEYS.filter((k) => effective.tokens.colors[k] !== undefined).map((key: ColorKey) => {
              const value = effective.tokens.colors[key] ?? '#000000';
              return (
                <label key={key} className="color-field">
                  <input
                    type="color"
                    data-testid={`theme-color-${key}`}
                    value={value.length === 7 ? value : '#000000'}
                    onChange={(e) => {
                      change({ tokens: { colors: { [key]: e.target.value } } });
                    }}
                  />
                  <span>{t(`themes.color.${key}`)}</span>
                  <code>{value}</code>
                </label>
              );
            })}
          </div>
          {issues.length > 0 && (
            <ul className="contrast-issues" data-testid="contrast-issues">
              {issues.map((issue) => (
                <li key={`${issue.foreground}-${issue.background}`} className={`badge badge--warning`}>
                  {t(issue.severity === 'hidden' ? 'themes.contrastHidden' : 'themes.contrastLow', {
                    fg: t(`themes.color.${issue.foreground}`),
                    bg:
                      issue.background === 'page' ? t('themes.page') : t(`themes.color.${issue.background}`),
                    ratio: issue.ratio,
                  })}
                </li>
              ))}
            </ul>
          )}
        </fieldset>

        <fieldset className="card">
          <legend>{t('themes.pageLayout')}</legend>
          <div className="field-row field-row--3">
            <label className="field">
              <span className="field-label">{t('export.pageSize')}</span>
              <select
                value={variant?.pageSize ?? 'A4'}
                onChange={(e) => {
                  const pageSize = e.target.value as PageSize;
                  editActiveVariant((v) => ({ ...v, pageSize }));
                }}
              >
                {PAGE_SIZES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
            {sidebar && (
              <label className="field">
                <span className="field-label">{t('themes.sidebarWidth')}</span>
                <input
                  type="number"
                  min={30}
                  max={120}
                  step={1}
                  value={effective.tokens.sidebarWidth ?? 70}
                  onChange={(e) => {
                    const v = num(e.target.value);
                    if (v !== null) change({ tokens: { sidebarWidth: v } });
                  }}
                />
              </label>
            )}
          </div>
          <div className="field-row field-row--4">
            {(['top', 'right', 'bottom', 'left'] as Margin[]).map((m) => (
              <label key={m} className="field">
                <span className="field-label">{t(`themes.margin.${m}`)}</span>
                <input
                  type="number"
                  min={0}
                  max={60}
                  step={1}
                  data-testid={`theme-margin-${m}`}
                  value={effective.tokens.margins[m]}
                  onChange={(e) => {
                    const v = num(e.target.value);
                    if (v !== null) change({ tokens: { margins: { [m]: v } } });
                  }}
                />
              </label>
            ))}
          </div>
        </fieldset>

        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        {status && (
          <p className="notice" role="status">
            {status}
          </p>
        )}

        <div className="button-row">
          {selected.source === 'user' && patch && (
            <button
              type="button"
              className="button button--primary"
              data-testid="theme-save"
              onClick={() => void save('update')}
            >
              {t('themes.save')}
            </button>
          )}
          {naming ? (
            <form
              className="inline-form"
              onSubmit={(e) => {
                e.preventDefault();
                if (newName.trim() !== '') void save('new');
              }}
            >
              <label className="visually-hidden" htmlFor={`${ids}-new-name`}>
                {t('themes.newName')}
              </label>
              <input
                id={`${ids}-new-name`}
                data-testid="theme-new-name"
                value={newName}
                placeholder={t('themes.newName')}
                onChange={(e) => {
                  setNewName(e.target.value);
                }}
              />
              <button type="submit" className="button button--primary" data-testid="theme-save-new">
                {t('themes.create')}
              </button>
              <button
                type="button"
                className="button"
                onClick={() => {
                  setNaming(false);
                }}
              >
                {t('editor.cancel')}
              </button>
            </form>
          ) : (
            <button
              type="button"
              className="button"
              data-testid="theme-save-as"
              onClick={() => {
                setNaming(true);
              }}
            >
              {t('themes.saveAs')}
            </button>
          )}
          {patch && (
            <button
              type="button"
              className="button"
              data-testid="theme-discard"
              onClick={settings.discardDraft}
            >
              {t('themes.discard')}
            </button>
          )}
          <button
            type="button"
            className="button"
            data-testid="theme-export"
            onClick={() => {
              setError(null);
              setStatus(null);
              void window.cvApi.exportTheme(selected.id).then((result) => {
                if (result.status === 'saved') setStatus(t('themes.exported', { file: result.fileName }));
                else if (result.status === 'error') setError(result.message);
              });
            }}
          >
            {t('themes.export')}
          </button>
          {selected.source === 'user' && (
            <button
              type="button"
              className="button button--danger"
              data-testid="theme-delete"
              onClick={() => {
                const deleted = selected.id;
                const shown = name(selected.name);
                void (async () => {
                  const ok = await confirmAction({
                    title: t('confirm.deleteTheme.title', { name: shown }),
                    body: t('confirm.deleteTheme.body'),
                    confirmLabel: t('confirm.delete'),
                    tone: 'danger',
                  });
                  if (!ok) return;
                  if (!(await settings.deleteTheme(deleted))) {
                    setStatus(null);
                    setError(t('themes.notDeleted', { name: shown }));
                    return;
                  }
                  useProjectStore.getState().apply((d) => replaceVariantTheme(d, deleted, DEFAULT_THEME_ID));
                  notifySuccess(t('done.themeDeleted', { name: shown }));
                })();
              }}
            >
              {t('themes.delete')}
            </button>
          )}
        </div>
      </section>

      <aside className="themes__preview">
        <PreviewPane locale={editLocale} windowSource={FOLLOW_ACTIVE} />
      </aside>
    </div>
  );
}
