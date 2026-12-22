import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { inlineText, parseMarkdown, type Block, type Inline } from '@shared/markdown';
import { isUiLanguage, UI_LANGUAGES, type UiLanguage } from '@shared/preferences';
import videos from '../../../../docs/manual/videos.json';
import { applyUiLanguage } from '../i18n';

/**
 * The user manual's window (ADR 0027): the chapters of `docs/manual/<lang>/` and their pictures, bundled into
 * the app at build time (offline), rendered from the Markdown tree — never as HTML.
 */

const SOURCES = import.meta.glob<string>('../../../../docs/manual/*/[0-9][0-9]-*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
});
const IMAGES = import.meta.glob<string>('../../../../docs/manual/images/*/*.webp', {
  query: '?url',
  import: 'default',
  eager: true,
});
/** The chapters' videos (ADR 0030): MP4 files bundled like the pictures, played here — offline, no browser. */
const VIDEO_FILES = import.meta.glob<string>('../../../../docs/manual/videos/*.mp4', {
  query: '?url',
  import: 'default',
  eager: true,
});

interface Chapter {
  /** File name without `.md`: `03-variants`. */
  id: string;
  title: string;
  blocks: Block[];
  /** Lower-case text without accents, for the search. */
  plain: string;
}

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

function blockText(block: Block): string {
  switch (block.type) {
    case 'image':
      return block.alt;
    case 'list':
      return block.items.map(inlineText).join(' ');
    default:
      return inlineText(block.children);
  }
}

const CHAPTERS: Record<string, Chapter[]> = {};
for (const [path, source] of Object.entries(SOURCES).sort(([a], [b]) => a.localeCompare(b))) {
  const match = /\/manual\/([a-z]{2})\/(\d{2}-[a-z0-9-]+)\.md$/.exec(path);
  if (!match?.[1] || !match[2]) continue;
  const blocks = parseMarkdown(source);
  const heading = blocks.find((b) => b.type === 'heading');
  const chapter = {
    id: match[2],
    title: heading?.type === 'heading' ? inlineText(heading.children) : match[2],
    blocks,
    plain: fold(blocks.map(blockText).join(' ')),
  };
  (CHAPTERS[match[1]] ??= []).push(chapter);
}

/** `../images/es/editor.webp`, written in `docs/manual/es/`, → the bundled picture's URL. */
function imageUrl(src: string): string | undefined {
  const name = /^\.\.\/images\/([a-z]{2})\/([\w-]+\.webp)$/.exec(src);
  return name ? IMAGES[`../../../../docs/manual/images/${name[1] ?? ''}/${name[2] ?? ''}`] : undefined;
}

const VIDEOS = videos as { chapters: Record<string, string> };

/** The bundled video of a chapter in a language, if it was recorded. */
function videoUrl(language: string, id: string | undefined): string | undefined {
  return id === undefined ? undefined : VIDEO_FILES[`../../../../docs/manual/videos/${language}-${id}.mp4`];
}

export function ManualApp() {
  const { t } = useTranslation();
  const [language, setLanguage] = useState<UiLanguage>('es');
  const [chapterId, setChapterId] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    const api = window.manualApi;
    if (!api) return;
    const show = (view: { language: string; chapter: string | null }) => {
      if (isUiLanguage(view.language)) {
        setLanguage(view.language);
        void applyUiLanguage(view.language);
      }
      setChapterId(view.chapter);
      setQuery('');
    };
    const stop = api.onShow(show);
    void api
      .current()
      .then((view) => {
        if (view) show(view);
      })
      .catch(() => undefined);
    return stop;
  }, []);

  const chapters = useMemo(() => CHAPTERS[language] ?? [], [language]);
  const index = Math.max(
    0,
    chapters.findIndex((c) => c.id === chapterId),
  );
  const chapter = chapters[index];
  const results = useMemo(() => {
    const q = fold(query.trim());
    return q === '' ? chapters : chapters.filter((c) => c.plain.includes(q));
  }, [chapters, query]);

  useEffect(() => {
    document.title = chapter ? `${chapter.title} — ${t('manual.title')}` : t('manual.title');
  }, [chapter, t]);

  const go = (id: string) => {
    setChapterId(id);
    document.getElementById('manual-content')?.scrollTo({ top: 0 });
  };

  const openExternal = (href: string) => {
    void window.manualApi?.openExternal(href).catch(() => undefined);
  };

  const renderInline = (inlines: readonly Inline[]): ReactNode =>
    inlines.map((i, k) => {
      switch (i.type) {
        case 'text':
          return <Fragment key={k}>{i.text}</Fragment>;
        case 'code':
          return <code key={k}>{i.text}</code>;
        case 'strong':
          return <strong key={k}>{renderInline(i.children)}</strong>;
        case 'em':
          return <em key={k}>{renderInline(i.children)}</em>;
        case 'link': {
          const chapterLink = /^(\d{2}-[a-z0-9-]+)\.md$/.exec(i.href)?.[1];
          if (chapterLink !== undefined) {
            return (
              <button
                key={k}
                type="button"
                className="button--link"
                onClick={() => {
                  go(chapterLink);
                }}
              >
                {renderInline(i.children)}
              </button>
            );
          }
          if (i.href.startsWith('https://')) {
            return (
              <a
                key={k}
                href={i.href}
                onClick={(e) => {
                  e.preventDefault();
                  openExternal(i.href);
                }}
              >
                {renderInline(i.children)}
              </a>
            );
          }
          return <Fragment key={k}>{renderInline(i.children)}</Fragment>;
        }
      }
    });

  const renderBlock = (block: Block, k: number): ReactNode => {
    switch (block.type) {
      case 'heading': {
        const Tag = block.level === 1 ? 'h1' : block.level === 2 ? 'h2' : 'h3';
        return <Tag key={k}>{renderInline(block.children)}</Tag>;
      }
      case 'paragraph':
        return <p key={k}>{renderInline(block.children)}</p>;
      case 'note':
        return (
          <p key={k} className="manual__note">
            {renderInline(block.children)}
          </p>
        );
      case 'list': {
        const items = block.items.map((item, j) => <li key={j}>{renderInline(item)}</li>);
        return block.ordered ? <ol key={k}>{items}</ol> : <ul key={k}>{items}</ul>;
      }
      case 'image': {
        const url = imageUrl(block.src);
        return url ? (
          <figure key={k} className="manual__figure">
            <img src={url} alt={block.alt} loading="lazy" />
            <figcaption>{block.alt}</figcaption>
          </figure>
        ) : null;
      }
    }
  };

  const video = videoUrl(language, chapter ? VIDEOS.chapters[chapter.id] : undefined);
  return (
    <div className="manual" data-testid="manual" data-language={language}>
      <nav className="manual__nav" aria-label={t('manual.chapters')}>
        <div className="manual__languages" role="group" aria-label={t('manual.language')}>
          {UI_LANGUAGES.map((l) => (
            <button
              key={l}
              type="button"
              className="button button--small"
              aria-pressed={l === language}
              data-testid={`manual-lang-${l}`}
              onClick={() => {
                setLanguage(l);
                void applyUiLanguage(l);
              }}
            >
              {t(`languages.${l}`)}
            </button>
          ))}
        </div>
        <input
          type="search"
          className="manual__search"
          data-testid="manual-search"
          placeholder={t('manual.search')}
          aria-label={t('manual.search')}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
          }}
        />
        <ol className="manual__chapters">
          {results.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                className="manual__chapter"
                data-testid={`manual-chapter-${c.id}`}
                aria-current={c.id === chapter?.id ? 'page' : undefined}
                onClick={() => {
                  go(c.id);
                }}
              >
                {c.title}
              </button>
            </li>
          ))}
        </ol>
        {results.length === 0 && <p className="muted">{t('manual.noResults')}</p>}
      </nav>
      <main
        className="manual__content"
        id="manual-content"
        data-testid="manual-content"
        data-chapter={chapter?.id}
      >
        {chapter ? chapter.blocks.map(renderBlock) : <p className="muted">{t('manual.empty')}</p>}
        {video !== undefined && (
          // key: a new chapter or language loads its own video from the start.
          <figure key={video} className="manual__figure manual__video">
            <video
              src={video}
              controls
              preload="metadata"
              playsInline
              aria-labelledby="manual-video-caption"
              data-testid="manual-video"
            />
            <figcaption id="manual-video-caption">{t('manual.video')}</figcaption>
          </figure>
        )}
        <div className="manual__pager">
          <button
            type="button"
            className="button"
            data-testid="manual-prev"
            disabled={index === 0}
            onClick={() => {
              const previous = chapters[index - 1];
              if (previous) go(previous.id);
            }}
          >
            {t('manual.previous')}
          </button>
          <button
            type="button"
            className="button"
            data-testid="manual-next"
            disabled={index >= chapters.length - 1}
            onClick={() => {
              const next = chapters[index + 1];
              if (next) go(next.id);
            }}
          >
            {t('manual.next')}
          </button>
        </div>
      </main>
    </div>
  );
}
