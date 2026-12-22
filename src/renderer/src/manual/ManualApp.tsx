import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { inlineText, parseMarkdown, type Block, type Inline } from '@shared/markdown';
import { isUiLanguage, UI_LANGUAGES, type UiLanguage } from '@shared/preferences';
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
    case 'video':
      return block.caption;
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

/** The narration of each video as captions (ADR 0033), next to it: `es-export-pdf.vtt`. */
// `no-inline`: a small file would become a data: URL, which the CSP (rightly) refuses for a track.
const CAPTION_FILES = import.meta.glob<string>('../../../../docs/manual/videos/*.vtt', {
  query: '?url&no-inline',
  import: 'default',
  eager: true,
});

/** `../videos/es-export-pdf.mp4`, written in a chapter, → the bundled video's and captions' URLs (ADR 0032). */
function videoUrls(src: string): { video: string; captions: string | undefined } | undefined {
  const name = /^\.\.\/videos\/([\w-]+)\.mp4$/.exec(src)?.[1];
  const video = name ? VIDEO_FILES[`../../../../docs/manual/videos/${name}.mp4`] : undefined;
  return name && video
    ? { video, captions: CAPTION_FILES[`../../../../docs/manual/videos/${name}.vtt`] }
    : undefined;
}

const CAPTIONS_KEY = 'cv-builder.manualCaptions';

/** Captions on or off for every video, remembered on this computer (off by default: the narration speaks). */
function useCaptionsChoice(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(() => {
    try {
      return window.localStorage.getItem(CAPTIONS_KEY) === 'true';
    } catch {
      return false;
    }
  });
  return [
    on,
    (next: boolean) => {
      setOn(next);
      try {
        window.localStorage.setItem(CAPTIONS_KEY, String(next));
      } catch {
        // Not remembered; the switch still works.
      }
    },
  ];
}

/** A chapter's video with its narration as captions, which the reader turns on or off. */
function ManualVideo(props: {
  video: string;
  captions: string | undefined;
  caption: string;
  language: string;
  captionsOn: boolean;
  onCaptions: (on: boolean) => void;
  id: string;
}) {
  const { t } = useTranslation();
  const element = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const tracks = element.current?.textTracks;
    if (!tracks) return;
    const apply = () => {
      for (const track of tracks) track.mode = props.captionsOn ? 'showing' : 'hidden';
    };
    apply();
    // A track added after this effect (the video loading) gets the same mode.
    tracks.addEventListener('addtrack', apply);
    // Captions turned on or off from the video's own menu: the button (and the remembered choice) follow.
    const { onCaptions, captionsOn } = props;
    const follow = () => {
      const showing = [...tracks].some((track) => track.mode === 'showing');
      if (showing !== captionsOn) onCaptions(showing);
    };
    tracks.addEventListener('change', follow);
    return () => {
      tracks.removeEventListener('addtrack', apply);
      tracks.removeEventListener('change', follow);
    };
  }, [props.captionsOn, props.captions]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <figure className="manual__figure manual__video">
      <video
        ref={element}
        src={props.video}
        controls
        preload="metadata"
        playsInline
        aria-labelledby={props.id}
        data-testid="manual-video"
      >
        {props.captions !== undefined && (
          <track kind="captions" src={props.captions} srcLang={props.language} label={t('manual.captions')} />
        )}
      </video>
      <figcaption className="manual__video-caption">
        <span id={props.id}>{props.caption}</span>
        {props.captions !== undefined && (
          <button
            type="button"
            className="button button--small manual__captions"
            aria-pressed={props.captionsOn}
            data-testid="manual-captions"
            onClick={() => {
              props.onCaptions(!props.captionsOn);
            }}
          >
            {t('manual.captions')}
          </button>
        )}
      </figcaption>
    </figure>
  );
}

export function ManualApp() {
  const { t } = useTranslation();
  const [language, setLanguage] = useState<UiLanguage>('es');
  const [captionsOn, setCaptionsOn] = useCaptionsChoice();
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
      case 'video': {
        // Played here, from the app (ADR 0030/0032), with its narration as captions (ADR 0033).
        const urls = videoUrls(block.src);
        return urls ? (
          <ManualVideo
            key={`${String(k)}-${urls.video}`}
            video={urls.video}
            captions={urls.captions}
            caption={block.caption}
            language={language}
            captionsOn={captionsOn}
            onCaptions={setCaptionsOn}
            id={`manual-video-${String(k)}`}
          />
        ) : null;
      }
    }
  };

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
