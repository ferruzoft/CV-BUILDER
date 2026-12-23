/** The loading screen (ADR 0037) and the portable's window that comes before it. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { UI_LANGUAGES } from '@shared/preferences';
import { splashHtml } from '../../src/main/splash-html';

describe('splashHtml', () => {
  it.each(UI_LANGUAGES)(
    '%s: its language, a sentence, a progress bar, and nothing that runs or loads',
    (lang) => {
      const html = splashHtml(lang, false);
      expect(html).toContain(`<html lang="${lang}">`);
      expect(html).toContain('role="progressbar"');
      expect(html).toContain('prefers-reduced-motion');
      expect(html).not.toMatch(/<script|<link|<img|\son\w+=|url\((?!#)|@import/i);
    },
  );

  it('says something different in each language, and follows the appearance', () => {
    expect(
      new Set(UI_LANGUAGES.map((l) => /id="splash-text">([^<]+)/.exec(splashHtml(l, false))?.[1])).size,
    ).toBe(3);
    expect(splashHtml('en', true)).not.toBe(splashHtml('en', false));
  });
});

describe('the portable window while it unpacks (build/portable.nsi)', () => {
  const read = (file: string) => readFileSync(resolve(__dirname, '../..', file), 'utf8');
  const nsi = read('build/portable.nsi');

  it('speaks English (first: the one Windows falls back to), Spanish and Portuguese', () => {
    expect([...nsi.matchAll(/^LoadLanguageFile .*\\(\w+)\.nlf"/gm)].map((m) => m[1])).toEqual([
      'English',
      'SpanishInternational',
      'PortugueseBR',
    ]);
    for (const text of ['opening', 'failed', 'blocked']) {
      const ids = [...nsi.matchAll(new RegExp(`^LangString ${text} (\\d+) "(.+)"`, 'gm'))].map((m) => m[1]);
      expect(ids).toEqual(['1033', '3082', '1046']);
    }
  });

  it('is what dist:win builds, after the installers and before the release check', () => {
    const { scripts } = JSON.parse(read('package.json')) as { scripts: Record<string, string> };
    expect(scripts['dist:win']).toMatch(/--win --publish never && node scripts\/build-portable\.mjs && node/);
    expect(read('electron-builder.yml')).not.toMatch(/target: portable/);
    expect(read('electron-builder.portable.yml')).toContain('script: build/portable.nsi');
  });
});
