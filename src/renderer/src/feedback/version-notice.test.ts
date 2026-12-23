import { createInstance } from 'i18next';
import { describe, expect, it } from 'vitest';
import en from '../i18n/locales/en.json';
import es from '../i18n/locales/es.json';
import pt from '../i18n/locales/pt.json';
import { versionNotice } from './version-notice';

const translator = (lng: string) => {
  const i18n = createInstance();
  void i18n.init({
    lng,
    initAsync: false,
    resources: { en: { translation: en }, es: { translation: es }, pt: { translation: pt } },
    interpolation: { escapeValue: false },
  });
  return i18n.t;
};

describe('versionNotice (ADR 0038)', () => {
  it('says nothing when no other version opened the data', () => {
    expect(versionNotice({ change: null, portable: true }, translator('en'))).toBeNull();
  });

  it.each([
    ['en', 'updated to version 0.1.2', 'from version 0.1.1 to 0.1.2', 'older version', 'portable'],
    [
      'es',
      'a la versión 0.1.2',
      'de la versión 0.1.1 a la 0.1.2',
      'anterior a la que usabas (0.1.3)',
      'portable',
    ],
    [
      'pt',
      'para a versão 0.1.2',
      'da versão 0.1.1 para a 0.1.2',
      'anterior à que você usava (0.1.3)',
      'portátil',
    ],
  ])(
    '%s: each case names its versions, and no placeholder is left',
    (lng, updated, from, older, portable) => {
      const t = translator(lng);
      const say = (change: Parameters<typeof versionNotice>[0]['change'], asPortable = false) =>
        versionNotice({ change, portable: asPortable }, t) ?? '';
      const texts = [
        say({ from: null, to: '0.1.2', kind: 'updated' }),
        say({ from: '0.1.1', to: '0.1.2', kind: 'updated' }),
        say({ from: '0.1.3', to: '0.1.2', kind: 'older' }),
        say({ from: null, to: '0.1.2', kind: 'updated' }, true),
      ];
      [updated, from, older, portable].forEach((expected, i) => {
        expect(texts[i]).toContain(expected);
      });
      for (const text of texts) expect(text).not.toMatch(/\{\{|update\./);
    },
  );
});
