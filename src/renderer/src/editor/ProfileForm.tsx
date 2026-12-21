import { useTranslation } from 'react-i18next';
import { missingLocalesForValue } from '@core/i18n/translation-status';
import { newId } from '@core/model/ids';
import { setProfileField, setProfileText } from '@core/model/operations';
import { field as makeField } from '@core/model/presets';
import { fieldDomId, useProjectStore } from '../store/project-store';
import { LocalizedTextInput, TextInput } from './fields/inputs';

const translatableText = makeField({ id: 'x', label: {}, type: 'text', translatable: true });

export function ProfileForm() {
  const { t } = useTranslation();
  const apply = useProjectStore((s) => s.apply);
  const editLocale = useProjectStore((s) => s.editLocale);
  const doc = useProjectStore((s) => s.document);
  if (!doc) return null;
  const { profile, locales } = doc;
  const ctx = { editLocale, defaultLocale: locales.default };
  const id = (fieldId: string) => fieldDomId({ fieldId });

  return (
    <section className="section-form" aria-labelledby="profile__heading" data-testid="profile-form">
      <div className="section-form__header">
        <h2 id="profile__heading">{t('editor.profile')}</h2>
      </div>

      <div className="field">
        <label className="field-label" htmlFor={id('name')}>
          {t('editor.profileFields.name')}
        </label>
        <TextInput
          id={id('name')}
          value={profile.name}
          onChange={(v) => {
            apply((d) => setProfileField(d, 'name', v));
          }}
        />
      </div>

      {(['headline', 'location'] as const).map((key) => (
        <div className="field" key={key}>
          <label className="field-label" htmlFor={id(key)}>
            {t(`editor.profileFields.${key}`)}
          </label>
          <LocalizedTextInput
            id={id(key)}
            value={profile[key]}
            ctx={ctx}
            missing={missingLocalesForValue(translatableText, profile[key], locales.available)}
            onChange={(v) => {
              apply((d) => setProfileText(d, key, editLocale, v[editLocale] ?? ''));
            }}
          />
        </div>
      ))}

      <div className="field-row">
        <div className="field">
          <label className="field-label" htmlFor={id('phone')}>
            {t('editor.profileFields.phone')}
          </label>
          <TextInput
            id={id('phone')}
            type="tel"
            value={profile.phone}
            onChange={(v) => {
              apply((d) => setProfileField(d, 'phone', v));
            }}
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor={id('email')}>
            {t('editor.profileFields.email')}
          </label>
          <TextInput
            id={id('email')}
            type="email"
            value={profile.email}
            onChange={(v) => {
              apply((d) => setProfileField(d, 'email', v));
            }}
          />
        </div>
      </div>

      {/* Focusable, so the readiness checklist can take the user to the links (ADR 0029). */}
      <fieldset className="field" id={id('links')} tabIndex={-1}>
        <legend className="field-label">{t('editor.profileFields.links')}</legend>
        <ul className="links-list">
          {profile.links.map((link, index) => {
            const update = (patch: Partial<typeof link>) => {
              apply((d) =>
                setProfileField(
                  d,
                  'links',
                  d.profile.links.map((l) => (l.id === link.id ? { ...l, ...patch } : l)),
                ),
              );
            };
            return (
              <li key={link.id} className="links-list__row">
                <label className="visually-hidden" htmlFor={`${link.id}__label`}>
                  {t('editor.profileFields.linkLabel')} {index + 1}
                </label>
                <input
                  id={`${link.id}__label`}
                  value={link.label}
                  placeholder={t('editor.profileFields.linkLabel')}
                  onChange={(e) => {
                    update({ label: e.target.value });
                  }}
                />
                <label className="visually-hidden" htmlFor={`${link.id}__url`}>
                  {t('editor.profileFields.linkUrl')} {index + 1}
                </label>
                <input
                  id={`${link.id}__url`}
                  type="url"
                  value={link.url}
                  placeholder="https://"
                  onChange={(e) => {
                    update({ url: e.target.value });
                  }}
                />
                <button
                  type="button"
                  className="button button--icon"
                  aria-label={t('editor.profileFields.removeLink', { label: link.label })}
                  onClick={() => {
                    apply((d) =>
                      setProfileField(
                        d,
                        'links',
                        d.profile.links.filter((l) => l.id !== link.id),
                      ),
                    );
                  }}
                >
                  ✕
                </button>
              </li>
            );
          })}
        </ul>
        <button
          type="button"
          className="button button--small"
          onClick={() => {
            apply((d) =>
              setProfileField(d, 'links', [
                ...d.profile.links,
                {
                  id: newId(
                    'link',
                    d.profile.links.map((l) => l.id),
                  ),
                  label: '',
                  url: '',
                },
              ]),
            );
          }}
        >
          + {t('editor.profileFields.addLink')}
        </button>
      </fieldset>
    </section>
  );
}
