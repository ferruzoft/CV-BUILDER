import { describe, expect, it } from 'vitest';
import en from '../../src/renderer/src/i18n/locales/en.json';
import es from '../../src/renderer/src/i18n/locales/es.json';
import pt from '../../src/renderer/src/i18n/locales/pt.json';

function keys(obj: unknown, prefix = ''): string[] {
  if (typeof obj !== 'object' || obj === null) return [prefix];
  return Object.entries(obj).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k));
}

describe('UI translations (es / pt / en)', () => {
  it('have exactly the same keys', () => {
    const esKeys = keys(es).sort();
    expect(keys(en).sort()).toEqual(esKeys);
    expect(keys(pt).sort()).toEqual(esKeys);
  });

  it('have no empty strings', () => {
    for (const [name, dict] of Object.entries({ en, es, pt })) {
      const flat = keys(dict).map((k) =>
        k.split('.').reduce<unknown>((o, p) => (o as Record<string, unknown>)[p], dict),
      );
      expect(
        flat.filter((v) => typeof v !== 'string' || v.trim() === ''),
        name,
      ).toEqual([]);
    }
  });
});
