import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import en from '../../src/renderer/src/i18n/locales/en.json';
import es from '../../src/renderer/src/i18n/locales/es.json';
import pt from '../../src/renderer/src/i18n/locales/pt.json';
import { MENU_LABELS } from '../../src/main/menu';

/**
 * The README in English, Mexican Spanish and Brazilian Portuguese (backlog item 12, ADR 0026) must not drift
 * apart: same sections, same links, same commands and tables, and the app's labels exactly as the app shows
 * them in that language.
 */

const ROOT = resolve(__dirname, '../..');
const FILES = { en: 'README.md', es: 'README.es-MX.md', pt: 'README.pt-BR.md' } as const;
type Lang = keyof typeof FILES;
const LANGS = Object.keys(FILES) as Lang[];
const read = (lang: Lang) => readFileSync(resolve(ROOT, FILES[lang]), 'utf8').replace(/\r\n/g, '\n');

/** Text outside fenced code blocks (headings and links inside code do not count). */
function prose(text: string): string {
  return text.replace(/```[\s\S]*?```/g, '');
}

const headings = (text: string) =>
  [...prose(text).matchAll(/^(#{1,6}) (.+)$/gm)].map((m) => m[1]?.length ?? 0);
const links = (text: string) => [...prose(text).matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1] ?? '');
const codeBlocks = (text: string) => [...text.matchAll(/```[\s\S]*?```/g)].map((m) => m[0]);
const tableRows = (text: string) =>
  prose(text)
    .split('\n')
    .filter((l) => l.startsWith('|')).length;
/** Bullets and numbered steps under each heading: a warning added in one language only changes these. */
const itemsPerSection = (text: string) =>
  prose(text)
    .split(/^#{1,6} .+$/m)
    .map((part) => part.split('\n').filter((l) => /^(\s*[-*]|\d+\.) /.test(l)).length);
/** Inline code (commands, paths, file names) outside fenced blocks, sorted: a typo in one translation shows. */
const inlineCode = (text: string) => [...prose(text).matchAll(/`([^`\n]+)`/g)].map((m) => m[1] ?? '').sort();

/** GitHub's heading anchors: lower case, punctuation dropped, spaces to hyphens. */
function slug(heading: string): string {
  return heading
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s/g, '-');
}

describe('README in three languages', () => {
  const docs = Object.fromEntries(LANGS.map((l) => [l, read(l)])) as Record<Lang, string>;

  it('has the same sections, at the same levels, in every language', () => {
    // Guards against a test that compares nothing with nothing.
    expect(headings(docs.en).length).toBeGreaterThan(8);
    expect(codeBlocks(docs.en).length).toBeGreaterThan(0);
    expect(tableRows(docs.en)).toBeGreaterThan(20);
    for (const lang of LANGS) expect(headings(docs[lang]), FILES[lang]).toEqual(headings(docs.en));
  });

  it('links to the same documents, and its in-page links reach a heading of that language', () => {
    const external = (lang: Lang) =>
      links(docs[lang])
        .filter((l) => !l.startsWith('#'))
        // The language line links the other two READMEs; it is checked on its own below.
        .filter((l) => !/^README(\.[\w-]+)?\.md$/.test(l))
        // Each README links the manual in its own language.
        .map((l) => l.replace(/^docs\/manual\/(en|es|pt)\//, 'docs/manual/*/'))
        .sort();
    for (const lang of LANGS) {
      expect(external(lang), FILES[lang]).toEqual(external('en'));
      const anchors = new Set(
        [...prose(docs[lang]).matchAll(/^#{1,6} (.+)$/gm)].map((m) => slug(m[1] ?? '')),
      );
      for (const target of links(docs[lang]).filter((l) => l.startsWith('#'))) {
        expect(anchors.has(target.slice(1)), `${FILES[lang]} → ${target}`).toBe(true);
      }
    }
  });

  it('keeps commands, paths and lists identical, and tables the same size', () => {
    for (const lang of LANGS) {
      expect(itemsPerSection(docs[lang]), FILES[lang]).toEqual(itemsPerSection(docs.en));
      expect(inlineCode(docs[lang]), FILES[lang]).toEqual(inlineCode(docs.en));
      expect(codeBlocks(docs[lang]), FILES[lang]).toEqual(codeBlocks(docs.en));
      expect(tableRows(docs[lang]), FILES[lang]).toBe(tableRows(docs.en));
    }
  });

  it('opens with a language line that marks its own language and links the others', () => {
    for (const lang of LANGS) {
      const line = docs[lang].split('\n')[2] ?? '';
      for (const other of LANGS) {
        if (other === lang) expect(line).not.toContain(`(${FILES[other]})`);
        else expect(line, FILES[lang]).toContain(`(${FILES[other]})`);
      }
    }
  });

  it('names the app’s buttons and menus exactly as the app shows them in that language', () => {
    const ui = { en, es, pt };
    for (const lang of LANGS) {
      const t = ui[lang];
      const menu = MENU_LABELS[lang];
      const labels = [
        t.welcome.importFile,
        t.settings.openDataFolder,
        t.projectZip.title,
        `${t.nav.settings} → ${t.settings.about}`,
        `${t.nav.settings} → _${t.settings.openDataFolder}_`,
        `${menu.help} → ${menu.tutorial}`,
      ];
      for (const label of labels) expect(docs[lang], `${FILES[lang]}: ${label}`).toContain(label);
    }
  });

  it('warns that only Windows is tested and macOS never was', () => {
    expect(docs.en).toContain('macOS has never been built or tested');
    expect(docs.es).toContain('macOS nunca se ha compilado ni probado');
    expect(docs.pt).toContain('O macOS nunca foi compilado nem testado');
  });
});
