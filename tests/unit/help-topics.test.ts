import { describe, expect, it } from 'vitest';
import { HELP_TOPICS } from '@shared/help-topics';
import en from '../../src/renderer/src/i18n/locales/en.json';
import es from '../../src/renderer/src/i18n/locales/es.json';
import pt from '../../src/renderer/src/i18n/locales/pt.json';

describe('help tips (ADR 0023)', () => {
  it.each([
    ['en', en],
    ['es', es],
    ['pt', pt],
  ] as const)('every topic has a real explanation in %s', (_lang, locale) => {
    const help = locale.help as Record<string, string>;
    for (const topic of HELP_TOPICS) {
      expect(help[topic], topic).toBeDefined();
      expect((help[topic] ?? '').length, topic).toBeGreaterThan(60);
    }
    expect(help.about).toContain('{{term}}');
  });
});
