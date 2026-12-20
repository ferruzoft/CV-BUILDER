/**
 * HTML renderer: ResolvedCv + theme → a complete, self-describing HTML document.
 * Used for the PDF (printed by Chromium with tagging), the live preview and the HTML export.
 *
 * Semantic structure (header, section/h2, ul/li, article) gives the tagged PDF a correct logical
 * structure and reading order. All user text is escaped; links are emitted only for https:/mailto:.
 */
import type { ResolvedCv, ResolvedItem, ResolvedLink, ResolvedSection } from '../resolver/types';
import { defaultDisplay, type DisplayMode, type Theme } from '../themes/manifest';
import { BASE_CSS, PAGE_DIMENSIONS_MM, pageCss, tokenCss } from './base-css';
import { cssIdent, esc } from './escape';
import { RATING_DEFS, ratingMarkup } from './rating-graphics';

export interface HtmlRenderOptions {
  /** @font-face CSS for the theme font (URLs differ for printing vs standalone HTML). */
  fontFaces: string;
  /** Extra CSS appended last (theme editor live tokens, Phase 3). */
  extraCss?: string;
  /** Content-Security-Policy written into the document itself (standalone HTML files, ADR 0021). */
  csp?: string;
}

/**
 * The CSP of a standalone HTML CV: it may only use its own inline styles and the data: fonts and pictures
 * inside it, so a theme's stylesheet cannot make the file fetch anything when a recruiter opens it.
 */
export const STANDALONE_HTML_CSP =
  "default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src data:; base-uri 'none'; form-action 'none'";

function link(l: ResolvedLink, text = l.display): string {
  return l.safe ? `<a href="${esc(l.url)}">${esc(text)}</a>` : esc(text);
}

function join(parts: string[], separator: string): string {
  return parts.join(`<span class="cv-sep" aria-hidden="true">${esc(separator)}</span>`);
}

function header(cv: ResolvedCv, theme: Theme): string {
  const p = cv.profile;
  const sep = theme.manifest.header.contactSeparator;
  const headline =
    theme.manifest.header.splitHeadline && p.headlineParts.length > 1
      ? p.headlineParts
          .map((part, i) => `<span class="cv-headline__part cv-headline__part--${i + 1}">${esc(part)}</span>`)
          .join('')
      : esc(p.headline);
  const contact = [
    p.location && esc(p.location),
    p.phone && esc(p.phone),
    p.email &&
      link({ label: 'email', url: `mailto:${p.email}`, display: p.email, safe: !/\s/.test(p.email) }),
    ...p.links.map((l) => link(l)),
  ].filter((x): x is string => typeof x === 'string' && x !== '');
  const top =
    `<header class="cv-header">` +
    `<h1 class="cv-name">${esc(p.name)}</h1>` +
    (p.headline ? `<p class="cv-headline">${headline}</p>` : '');

  if (theme.manifest.header.contact === 'section') {
    // Sidebar themes: a titled contact list, one item per line.
    const title = theme.manifest.header.contactTitle;
    const heading = title?.[cv.locale] ?? title?.[cv.locale.split('-')[0] ?? ''] ?? title?.en ?? 'Contact';
    return (
      `${top}</header>` +
      (contact.length
        ? `<section class="cv-section cv-section--contact" aria-labelledby="s-contact">` +
          `<h2 class="cv-section__title" id="s-contact">${esc(heading)}</h2>` +
          `<ul class="cv-contact-list">${contact.map((c) => `<li>${c}</li>`).join('')}</ul></section>`
        : '')
    );
  }
  return (
    top +
    (contact.length
      ? `<p class="cv-contact">${join(
          contact.map((c) => `<span class="cv-contact__item">${c}</span>`),
          sep,
        )}</p>`
      : '') +
    `</header>`
  );
}

export function itemName(item: ResolvedItem, useShort: boolean): string {
  return (
    (useShort && item.shortTitle) ||
    item.title ||
    item.organization ||
    item.body ||
    item.fields[0]?.text ||
    ''
  );
}

function tagsLines(item: ResolvedItem): string {
  return item.tags
    .map((t) => `<p class="cv-entry__tags"><strong>${esc(t.label)}:</strong> ${esc(t.values.join(', '))}</p>`)
    .join('');
}

function detailLines(item: ResolvedItem, hide: ReadonlySet<string>): string {
  return item.details
    .filter((f) => !hide.has(f.role ?? ''))
    .map((f) => {
      const value = f.url ? link(f.url) : esc(f.text);
      return `<p class="cv-entry__detail"><strong>${esc(f.label)}:</strong> ${value}</p>`;
    })
    .join('');
}

function entryDetailed(item: ResolvedItem, hide: ReadonlySet<string>): string {
  const hasOrg = item.organization !== '';
  const primary = hasOrg ? item.organization : item.title;
  const secondary = hasOrg ? item.title : item.subtitle;
  const loc =
    item.location && !hide.has('location')
      ? `<span class="cv-entry__loc"><span class="cv-sep" aria-hidden="true"> | </span>${esc(item.location)}</span>`
      : '';
  const urlLine = item.url && !hide.has('url') ? `<p class="cv-entry__url">${link(item.url)}</p>` : '';
  return (
    `<article class="cv-entry">` +
    `<div class="cv-entry__head"><p class="cv-entry__primary"><strong class="cv-entry__org">${esc(primary)}</strong>${loc}</p>` +
    (item.dates && !hide.has('period') ? `<p class="cv-entry__dates">${esc(item.dates)}</p>` : '') +
    `</div>` +
    (secondary ? `<p class="cv-entry__title">${esc(secondary)}</p>` : '') +
    (item.body ? `<p class="cv-entry__text">${esc(item.body)}</p>` : '') +
    (item.bullets.length
      ? `<ul class="cv-entry__bullets">${item.bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>`
      : '') +
    (hide.has('tags') ? '' : tagsLines(item)) +
    urlLine +
    detailLines(item, hide) +
    `</article>`
  );
}

function entryCompact(item: ResolvedItem, hide: ReadonlySet<string>): string {
  const hasOrg = item.organization !== '';
  const primary = hasOrg ? item.organization : item.title;
  const secondary = hasOrg ? item.title : item.subtitle;
  const text = [item.body, ...item.bullets].filter((t) => t !== '').join(' ');
  return (
    `<article class="cv-entry cv-entry--compact">` +
    `<div class="cv-entry__head"><p class="cv-entry__primary"><strong class="cv-entry__org">${esc(primary)}</strong>` +
    (secondary ? `<span class="cv-entry__title-inline"> – ${esc(secondary)}</span>` : '') +
    `</p>` +
    (item.dates && !hide.has('period') ? `<p class="cv-entry__dates">${esc(item.dates)}</p>` : '') +
    `</div>` +
    (text ? `<p class="cv-entry__text">${esc(text)}</p>` : '') +
    `</article>`
  );
}

export function ratedName(item: ResolvedItem): string {
  const name = item.title || item.fields[0]?.text || '';
  return item.level ? `${name} (${item.level})` : name;
}

function sectionBody(section: ResolvedSection, display: DisplayMode, cv: ResolvedCv, theme: Theme): string {
  const style = theme.manifest.sections[section.role] ?? {};
  const hide = new Set(style.hideRoles ?? []);
  const useShort = style.useShortTitle ?? false;
  // With the text style, an item that already has a text level ("native", "B2") does not repeat it.
  const rating = (item: ResolvedItem) =>
    cv.ratingStyle === 'text' && item.level !== ''
      ? ''
      : ratingMarkup(item.rating, cv.ratingStyle, cv.locale, cv.ratingIcon);
  const sep = theme.manifest.header.contactSeparator;

  switch (display) {
    case 'paragraph':
      return section.items
        .map((i) => `<p class="cv-paragraph">${esc(i.body || itemName(i, false))}</p>`)
        .join('');
    case 'bullets':
      return `<ul class="cv-list">${section.items.map((i) => `<li>${esc(itemName(i, useShort))}</li>`).join('')}</ul>`;
    case 'lines':
      return section.items
        .map((i) => {
          const value = i.url ? link(i.url) : esc(i.details[0]?.text ?? '');
          const name = i.title || i.fields[0]?.text || '';
          return `<p class="cv-line"><strong>${esc(name)}</strong>${value ? `: ${value}` : ''}</p>`;
        })
        .join('');
    case 'detailed':
      return section.items.map((i) => entryDetailed(i, hide)).join('');
    case 'compact':
      return section.items.map((i) => entryCompact(i, hide)).join('');
    case 'levels': {
      // Group by text level, highest level first (e.g. "Expert: a · b").
      const groups = new Map<string, { label: string; top: number; names: string[] }>();
      for (const item of section.items) {
        const key = item.rating?.levelId ?? '';
        const group = groups.get(key) ?? { label: item.rating?.levelLabel ?? '', top: -1, names: [] };
        group.names.push(ratedName(item));
        group.top = Math.max(group.top, item.rating?.value ?? -1);
        groups.set(key, group);
      }
      return [...groups.values()]
        .sort((a, b) => b.top - a.top)
        .map(
          (g) =>
            `<p class="cv-levels__row">${g.label ? `<strong class="cv-levels__label">${esc(g.label)}:</strong> ` : ''}` +
            `${esc(g.names.join(' · '))}</p>`,
        )
        .join('');
    }
    case 'inline':
      return `<p class="cv-inline">${join(
        section.items.map(
          (i) =>
            `<span class="cv-inline__item"><span class="cv-inline__name">${esc(ratedName(i))}</span>${rating(i)}</span>`,
        ),
        style.separator ?? sep,
      )}</p>`;
    case 'grid':
      return `<ul class="cv-grid">${section.items
        .map((i) => `<li><span class="cv-grid__name">${esc(ratedName(i))}</span>${rating(i)}</li>`)
        .join('')}</ul>`;
    case 'stacked':
      return `<ul class="cv-stacked">${section.items
        .map((i) => `<li><span class="cv-stacked__name">${esc(ratedName(i))}</span>${rating(i)}</li>`)
        .join('')}</ul>`;
  }
}

export function renderSection(section: ResolvedSection, cv: ResolvedCv, theme: Theme): string {
  const style = theme.manifest.sections[section.role];
  const display = style?.display ?? defaultDisplay(section.type, cv.ratingStyle);
  const id = `s-${cssIdent(section.id)}`;
  return (
    `<section class="cv-section cv-section--${cssIdent(section.role)} cv-display--${display}" aria-labelledby="${id}">` +
    `<h2 class="cv-section__title" id="${id}">${esc(section.title)}</h2>` +
    sectionBody(section, display, cv, theme) +
    (section.footnote ? `<p class="cv-footnote">${esc(section.footnote)}</p>` : '') +
    `</section>`
  );
}

/** A theme stylesheet must not be able to close the <style> element and inject markup. */
function safeCss(css: string): string {
  return css.replace(/<\/(style)/gi, '<\\/$1');
}

export function renderHtml(cv: ResolvedCv, theme: Theme, options: HtmlRenderOptions): string {
  const m = theme.manifest;
  const placement = (s: ResolvedSection) => m.sections[s.role]?.placement ?? 'main';
  const sidebarLayout = m.layout === 'sidebar-left' || m.layout === 'sidebar-right';
  const main = cv.sections.filter((s) => !sidebarLayout || placement(s) === 'main');
  const side = sidebarLayout ? cv.sections.filter((s) => placement(s) === 'sidebar') : [];
  const sectionsHtml = (list: ResolvedSection[]) => list.map((s) => renderSection(s, cv, theme)).join('');

  let body: string;
  if (sidebarLayout) {
    const aside = `<aside class="cv-sidebar">${header(cv, theme)}${sectionsHtml(side)}</aside>`;
    const content = `<main class="cv-main">${sectionsHtml(main)}</main>`;
    body = `<div class="cv-layout cv-layout--${m.layout}">${m.layout === 'sidebar-left' ? aside + content : content + aside}</div>`;
  } else {
    body = `<div class="cv-layout cv-layout--${m.layout}">${header(cv, theme)}<main class="cv-main">${sectionsHtml(main)}</main></div>`;
  }

  const classes = [
    'cv',
    `cv-theme--${cssIdent(m.id)}`,
    `cv-rating-style--${cv.ratingStyle}`,
    m.headings.uppercase ? 'cv-headings-upper' : '',
    m.headings.rule === 'below' ? 'cv-headings-rule' : '',
    m.pageBreaks.avoidInsideEntries ? 'cv-avoid-breaks' : '',
    m.pageBreaks.keepHeadingWithContent ? 'cv-keep-headings' : '',
  ].filter((c) => c !== '');

  const meta = cv.metadata;
  const width = PAGE_DIMENSIONS_MM[cv.pageSize].width;
  return (
    `<!doctype html><html lang="${esc(cv.locale)}"><head><meta charset="utf-8">` +
    (options.csp ? `<meta http-equiv="Content-Security-Policy" content="${esc(options.csp)}">` : '') +
    `<meta name="viewport" content="width=device-width, initial-scale=1">` +
    `<title>${esc(meta.title)}</title>` +
    (meta.author ? `<meta name="author" content="${esc(meta.author)}">` : '') +
    (meta.description ? `<meta name="description" content="${esc(meta.description)}">` : '') +
    (meta.keywords.length ? `<meta name="keywords" content="${esc(meta.keywords.join(', '))}">` : '') +
    (meta.generator ? `<meta name="generator" content="${esc(meta.generator)}">` : '') +
    // Everything inside <style> goes through safeCss: none of it may close the element.
    `<style>${safeCss(options.fontFaces)}\n${safeCss(tokenCss(m))}\n${pageCss(m, cv.pageSize)}\n${BASE_CSS}\n` +
    `@media screen{.cv-sheet{width:${width}mm}}\n${safeCss(theme.css)}\n${safeCss(options.extraCss ?? '')}</style>` +
    `</head><body class="${classes.join(' ')}">${RATING_DEFS}<div class="cv-sheet">${body}</div></body></html>`
  );
}
