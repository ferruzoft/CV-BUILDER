import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MANUAL_LINKS } from '@shared/manual-links';
import { parseMarkdown, type Block, type Inline } from '@shared/markdown';
import en from '../../src/renderer/src/i18n/locales/en.json';
import es from '../../src/renderer/src/i18n/locales/es.json';
import pt from '../../src/renderer/src/i18n/locales/pt.json';
import { MENU_LABELS } from '../../src/main/menu';
import { SHOTS, VIDEOS } from '../../scripts/manual/shots.mjs';

/**
 * The illustrated user manual (backlog item 18, ADR 0027) in English, Mexican Spanish and Brazilian Portuguese:
 * the same chapters, structure and pictures in every language, the app's buttons exactly as the app names them,
 * every picture regenerable by the capture script, short chapters and a size budget.
 */

const MANUAL = resolve(__dirname, '../../docs/manual');
const LANGS = ['en', 'es', 'pt'] as const;
type Lang = (typeof LANGS)[number];
const BUDGET_PER_LANGUAGE = 1.5 * 1024 * 1024;
/** The videos ship inside the app (ADR 0030, 0033): H.264 1280×800 with an AAC voice, 0.55–1.3 MB a flow. */
const MAX_VIDEO = 1.5 * 1024 * 1024;
const VIDEO_BUDGET = 12 * 1024 * 1024;
const MAX_IMAGE = 200 * 1024;
const MAX_WORDS = 450;

const chapterFiles = (lang: Lang) =>
  readdirSync(resolve(MANUAL, lang))
    .filter((f) => /^\d{2}-[a-z0-9-]+\.md$/.test(f))
    .sort();
const read = (lang: Lang, file: string) => readFileSync(resolve(MANUAL, lang, file), 'utf8');
const blocks = (lang: Lang, file: string) => parseMarkdown(read(lang, file));

function inlines(block: Block): Inline[] {
  if (block.type === 'image' || block.type === 'video') return [];
  if (block.type === 'list') return block.items.flat();
  return block.children;
}
function strongTexts(list: readonly Inline[]): string[] {
  return list.flatMap((i) => {
    if (i.type === 'strong') return [plain(i.children)];
    if (i.type === 'em' || i.type === 'link') return strongTexts(i.children);
    return [];
  });
}
function plain(list: readonly Inline[]): string {
  return list.map((i) => (i.type === 'text' || i.type === 'code' ? i.text : plain(i.children))).join('');
}
function links(list: readonly Inline[]): string[] {
  return list.flatMap((i) =>
    i.type === 'link' ? [i.href] : i.type === 'strong' || i.type === 'em' ? links(i.children) : [],
  );
}
const images = (list: Block[]) =>
  list.filter((b): b is Extract<Block, { type: 'image' }> => b.type === 'image');

/** Every text the app shows in a language: locale strings (placeholders as wildcards) and the native menu. */
function labelMatchers(lang: Lang): ((s: string) => boolean)[] {
  const values: string[] = [];
  const walk = (x: unknown) => {
    if (typeof x === 'string') values.push(x);
    else if (x !== null && typeof x === 'object') Object.values(x).forEach(walk);
  };
  walk({ en, es, pt }[lang]);
  values.push(...Object.values(MENU_LABELS[lang]));
  return values.map((v) => {
    const pattern = new RegExp(
      `^${v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{\\\{\w+\\\}\\\}/g, '.+')}$`,
    );
    // Exactly the label, or the label before its explanation in brackets.
    return (s: string) => pattern.test(s) || v.startsWith(`${s} (`);
  });
}

describe('the user manual', () => {
  it('has the same chapters in every language, each with a title, and an index listing them', () => {
    const files = chapterFiles('en');
    expect(files.length).toBeGreaterThanOrEqual(8);
    for (const lang of LANGS) {
      expect(chapterFiles(lang), lang).toEqual(files);
      const index = read(lang, 'README.md');
      const listed = [...index.matchAll(/\]\((\d{2}-[a-z0-9-]+\.md)\)/g)].map((m) => m[1]);
      expect(listed, `${lang}/README.md`).toEqual(files);
      for (const file of files)
        expect(blocks(lang, file)[0], `${lang}/${file}`).toMatchObject({ type: 'heading', level: 1 });
    }
  });

  it('keeps the same structure, lists and pictures in every language', () => {
    const shape = (list: Block[]) =>
      list.map((b) =>
        b.type === 'heading'
          ? `h${String(b.level)}`
          : b.type === 'list'
            ? `${b.ordered ? 'ol' : 'ul'}${String(b.items.length)}`
            : b.type === 'image'
              ? `img:${b.src.replace(/\/(en|es|pt)\//, '/*/')}`
              : b.type === 'video'
                ? `video:${b.src.replace(/\/(en|es|pt)-/, '/*-')}`
                : b.type,
      );
    for (const file of chapterFiles('en')) {
      for (const lang of LANGS)
        expect(shape(blocks(lang, file)), `${lang}/${file}`).toEqual(shape(blocks('en', file)));
    }
  });

  it('names the app’s buttons exactly as the app shows them in that language', () => {
    for (const lang of LANGS) {
      const matchers = labelMatchers(lang);
      const known = (s: string) =>
        matchers.some((m) => m(s)) ||
        (s.includes(' → ') && s.split(' → ').every((part) => matchers.some((m) => m(part))));
      for (const file of [...chapterFiles(lang), 'README.md']) {
        for (const label of blocks(lang, file)
          .flatMap(inlines)
          .flatMap((i) => strongTexts([i]))) {
          expect(known(label), `${lang}/${file}: **${label}** is not a label of the app`).toBe(true);
        }
      }
    }
  });

  it('links only to its own chapters or to https pages', () => {
    for (const lang of LANGS) {
      const files = new Set(chapterFiles(lang));
      for (const file of chapterFiles(lang)) {
        for (const href of blocks(lang, file)
          .flatMap(inlines)
          .flatMap((i) => links([i]))) {
          expect(files.has(href) || href.startsWith('https://'), `${lang}/${file} → ${href}`).toBe(true);
        }
      }
    }
  });

  it('has exactly the web addresses that its window may open (src/shared/manual-links.ts)', () => {
    for (const lang of LANGS) {
      const web = chapterFiles(lang)
        .flatMap((file) => blocks(lang, file).flatMap(inlines))
        .flatMap((i) => links([i]))
        .filter((href) => href.startsWith('https://'));
      expect([...new Set(web)].sort(), lang).toEqual([...MANUAL_LINKS].sort());
    }
  });

  it('shows pictures that exist, in its own language, each one made by the capture script', () => {
    const shotIds = new Set(SHOTS.map((s) => s.id));
    for (const lang of LANGS) {
      const used = new Set<string>();
      for (const file of chapterFiles(lang)) {
        for (const img of images(blocks(lang, file))) {
          const m = /^\.\.\/images\/([a-z]{2})\/([a-z0-9-]+)\.webp$/.exec(img.src);
          expect(m?.[1], `${lang}/${file}: ${img.src}`).toBe(lang);
          const id = m?.[2] ?? '';
          expect(existsSync(resolve(MANUAL, 'images', lang, `${id}.webp`)), `${lang}/${id}.webp`).toBe(true);
          expect(shotIds.has(id), `no capture for ${id}`).toBe(true);
          expect(SHOTS.find((s) => s.id === id)?.chapter, id).toBe(file.replace(/\.md$/, ''));
          expect(img.alt.length, `${lang}/${id}: alt text`).toBeGreaterThan(10);
          used.add(id);
        }
      }
      const onDisk = readdirSync(resolve(MANUAL, 'images', lang)).map((f) => f.replace(/\.webp$/, ''));
      expect(onDisk.sort(), `${lang}: pictures nobody shows`).toEqual([...used].sort());
      expect([...shotIds].sort(), `${lang}: captures nobody shows`).toEqual([...used].sort());
    }
  });

  it('stays light and short: a size budget per language, small pictures, short chapters', () => {
    for (const lang of LANGS) {
      const dir = resolve(MANUAL, 'images', lang);
      const sizes = readdirSync(dir).map((f) => statSync(resolve(dir, f)).size);
      for (const size of sizes) expect(size).toBeLessThanOrEqual(MAX_IMAGE);
      expect(
        sizes.reduce((a, b) => a + b, 0),
        `${lang} pictures`,
      ).toBeLessThanOrEqual(BUDGET_PER_LANGUAGE);
      for (const file of chapterFiles(lang)) {
        const words = read(lang, file)
          .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
          .split(/\s+/)
          .filter(Boolean).length;
        expect(words, `${lang}/${file}`).toBeLessThanOrEqual(MAX_WORDS);
      }
    }
  });

  it('shows recorded videos in their own language and chapter, small, and none nobody shows (ADR 0030, 0032)', () => {
    const expected: string[] = [];
    for (const lang of LANGS) {
      for (const file of chapterFiles(lang)) {
        for (const block of blocks(lang, file)) {
          if (block.type !== 'video') continue;
          const name = /^\.\.\/videos\/([a-z]{2})-([\w-]+)\.mp4$/.exec(block.src);
          expect(name?.[1], `${lang}/${file} → ${block.src}`).toBe(lang);
          const id = name?.[2] ?? '';
          // Recorded by the video script, for this chapter.
          expect(
            VIDEOS.some((v) => v.id === id && `${v.chapter}.md` === file),
            `${lang}/${file} → ${id}`,
          ).toBe(true);
          expect(block.caption.trim(), `${lang}/${file} → ${id}: caption`).not.toBe('');
          expected.push(`${lang}-${id}.mp4`);
        }
      }
    }
    expect(expected.length).toBeGreaterThan(0);
    const dir = resolve(MANUAL, 'videos');
    // Each video comes with its captions (ADR 0033).
    const withCaptions = expected.flatMap((f) => [f, f.replace(/\.mp4$/, '.vtt')]);
    expect(readdirSync(dir).sort()).toEqual(withCaptions.sort());
    const sizes = expected.map((f) => statSync(resolve(dir, f)).size);
    for (const size of sizes) expect(size).toBeLessThanOrEqual(MAX_VIDEO);
    expect(sizes.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(VIDEO_BUDGET);
    // An MP4 file (ISO base media): "ftyp" at byte 4.
    for (const f of expected)
      expect(readFileSync(resolve(dir, f)).subarray(4, 8).toString('latin1'), f).toBe('ftyp');
  });

  it('captions each video with exactly the lines its voice says, in order of time (ADR 0033)', () => {
    const dir = resolve(MANUAL, 'videos');
    const cue = /^(\d{2}):(\d{2}):(\d{2})\.(\d{3}) --> (\d{2}):(\d{2}):(\d{2})\.(\d{3})$/;
    const seconds = (m: RegExpExecArray, at: number) =>
      Number(m[at]) * 3600 + Number(m[at + 1]) * 60 + Number(m[at + 2]) + Number(m[at + 3]) / 1000;
    for (const video of VIDEOS) {
      for (const lang of LANGS) {
        const file = `${lang}-${video.id}.vtt`;
        const lines = readFileSync(resolve(dir, file), 'utf8').replace(/\r\n/g, '\n').split('\n');
        expect(lines[0], file).toBe('WEBVTT');
        const texts: string[] = [];
        let last = 0;
        lines.forEach((line, i) => {
          const m = cue.exec(line);
          if (!m) return;
          const [start, end] = [seconds(m, 1), seconds(m, 5)];
          expect(
            start,
            `${file}: cue ${String(texts.length + 1)} starts after the one before`,
          ).toBeGreaterThanOrEqual(last);
          expect(end, `${file}: cue ${String(texts.length + 1)} ends after it starts`).toBeGreaterThan(start);
          last = end;
          texts.push(lines[i + 1] ?? '');
        });
        // Every line written for the video is said (and captioned) once; a changed line means recording it again.
        const written = Object.values(video.lines ?? {}).map((l) => l[lang]);
        expect(texts.slice().sort(), file).toEqual(written.slice().sort());
        expect(texts.length, file).toBeGreaterThan(0);
      }
    }
  });
});
