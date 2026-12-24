import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { migrateToCurrent } from '@core/migrations';
import { seedV1Schema } from '@core/migrations/v1-seed';
import { secondLanguage, starterExample, type StarterLanguage } from '@core/starter/starter-kit';
import { buildStarterKit } from '../../src/main/storage/starter-kit';
import en from '../../src/renderer/src/i18n/locales/en.json';
import es from '../../src/renderer/src/i18n/locales/es.json';
import pt from '../../src/renderer/src/i18n/locales/pt.json';

/** The import starter kit (ADR 0023): it must keep importing, cover the format, and stay fictitious. */

const DIR = resolve(__dirname, '../../resources/starter-kit');
const UI = { en, es, pt };
const LANGUAGES: StarterLanguage[] = ['en', 'es', 'pt'];
const master = JSON.parse(readFileSync(join(DIR, 'cv-example.master.json'), 'utf8')) as Record<
  string,
  unknown
>;

/** Every object keyed only by language codes. */
function localized(value: unknown, out: Record<string, unknown>[] = []): Record<string, unknown>[] {
  if (Array.isArray(value)) value.forEach((v) => localized(v, out));
  else if (typeof value === 'object' && value !== null) {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj);
    if (keys.length > 0 && keys.every((k) => ['en', 'es', 'pt'].includes(k))) out.push(obj);
    else Object.values(obj).forEach((v) => localized(v, out));
  }
  return out;
}

describe('starter kit example', () => {
  it('uses every top-level key of the seed format, so it shows everything', () => {
    const keys = Object.keys(seedV1Schema.shape);
    expect(Object.keys(master)).toEqual(expect.arrayContaining(keys));
  });

  it('is fictitious: reserved domains and 555 phone numbers only', () => {
    const text = JSON.stringify(master);
    for (const url of text.match(/https?:\/\/[^"\s]+/g) ?? [])
      expect(url).toMatch(/^https:\/\/(www\.)?example\.(com|org)\//);
    for (const email of text.match(/[\w.+-]+@[\w.-]+/g) ?? []) expect(email).toMatch(/@example\.(com|org)$/);
    const person = master.person as { phone: string };
    expect(person.phone).toMatch(/555 01\d\d$/);
  });

  it.each(LANGUAGES)(
    'in %s: that language plus a second one, and it imports without losing anything',
    (lang) => {
      const example = starterExample(master, lang);
      expect(example.defaultLocale).toBe(lang);
      expect(example.locales).toEqual([lang, secondLanguage(lang)]);
      expect(example).not.toHaveProperty('$comment');
      for (const texts of localized(example))
        expect(Object.keys(texts).sort()).toEqual([lang, secondLanguage(lang)].sort());

      const migrated = migrateToCurrent(example);
      expect(migrated.ok).toBe(true);
      if (!migrated.ok) return;
      const doc = migrated.document;
      expect(doc.profile.name).toBe('Valeria Example Torres');
      // Every list of the example became its own section, with all its entries.
      const sectionOf: Record<string, string> = {
        skills: 'skills',
        languages: 'languages',
        experience: 'experience',
        earlierExperience: 'earlier-experience',
        education: 'education',
        certifications: 'certifications',
        achievements: 'achievements',
      };
      for (const [key, sectionId] of Object.entries(sectionOf)) {
        const section = doc.sections.find((s) => s.id === sectionId);
        expect(section?.items.length, key).toBe((example[key] as unknown[]).length);
      }
    },
  );
});

describe('starter kit zip', () => {
  it.each(LANGUAGES)(
    'in %s: the example, a guide that names every field, and a prompt in that language',
    async (lang) => {
      const zip = await JSZip.loadAsync(await buildStarterKit(DIR, lang));
      expect(Object.keys(zip.files).sort()).toEqual(['AI-PROMPT.md', 'README.md', 'cv-example.json']);
      const example = JSON.parse((await zip.file('cv-example.json')?.async('string')) ?? '') as Record<
        string,
        unknown
      >;
      expect(example.defaultLocale).toBe(lang);

      const readme = (await zip.file('README.md')?.async('string')) ?? '';
      for (const key of Object.keys(seedV1Schema.shape))
        expect(readme, `README mentions ${key}`).toContain(`\`${key}\``);
      expect(readme).toMatch(/[Pp]rivac/);

      // The app's buttons, exactly as the interface shows them in that language.
      const ui = UI[lang];
      expect(readme).toContain(`**${ui.welcome.importFile}**`);
      expect(readme.replace(/\s+/g, ' ')).toContain(ui.home.other);
      // Without an AI (backlog items 20 and 35): the empty-CV button and the two import errors, as the app words them.
      const flat = readme.replace(/\s+/g, ' ');
      expect(readme).toContain(`**${ui.welcome.startEmpty}**`);
      expect(flat).toContain(`**${ui.importError.corrupt}**`);
      expect(flat).toContain(`**${ui.importError.invalid}**`);
      expect(flat).toContain(`**${ui.importProblem.copy}**`);
      expect(flat).toContain(`\`experience → ${ui.importProblem.item.replace('{{n}}', '1')} → start\``);
      const prompt = (await zip.file('AI-PROMPT.md')?.async('string')) ?? '';
      expect(prompt).toContain(`**${ui.welcome.importFile}**`);
      expect(prompt).toContain(`"defaultLocale"`);
      expect(prompt).toContain(`"${lang}"`);
    },
  );
});
