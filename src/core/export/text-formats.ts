/**
 * Markdown and ATS plain-text renderers. Both consume the same ResolvedCv as the PDF/HTML,
 * so a content change shows up identically in every format.
 *
 * Plain text is deliberately simple for applicant tracking systems: one column, standard
 * headings, one fact per line, dates in a consistent format, "- " bullets, no symbols.
 */
import { emailLink } from '../resolver/resolve';
import type { ResolvedCv, ResolvedItem, ResolvedLink, ResolvedSection } from '../resolver/types';

// ---------------------------------------------------------------- shared helpers

function ratedName(item: ResolvedItem): string {
  const name = item.title || item.fields[0]?.text || '';
  return item.level ? `${name} (${item.level})` : name;
}

/** Rated items grouped by text level (highest first): [["Expert", ["A", "B"]], …]. */
function levelGroups(section: ResolvedSection): [string, string[]][] {
  const groups = new Map<string, { label: string; top: number; names: string[] }>();
  for (const item of section.items) {
    const key = item.rating?.levelId ?? '';
    const g = groups.get(key) ?? { label: item.rating?.levelLabel ?? '', top: -1, names: [] };
    g.names.push(ratedName(item));
    g.top = Math.max(g.top, item.rating?.value ?? -1);
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => b.top - a.top).map((g) => [g.label, g.names]);
}

function contactParts(cv: ResolvedCv): string[] {
  const p = cv.profile;
  return [p.location, p.phone, p.email, ...p.links.map((l) => l.display)].filter((x) => x !== '');
}

function entryHeading(item: ResolvedItem): { primary: string; secondary: string } {
  return item.organization
    ? { primary: item.organization, secondary: item.title }
    : { primary: item.title || item.fields[0]?.text || '', secondary: item.subtitle };
}

const isRated = (s: ResolvedSection) => s.type === 'ratedList' && s.items.some((i) => i.rating !== undefined);

// ---------------------------------------------------------------- Markdown

/** Escapes characters with meaning in Markdown inline text. */
export function escapeMarkdown(text: string): string {
  return text.replace(/([\\`*_[\]<>|])/g, '\\$1').replace(/^(#{1,6}\s|[-+]\s|\d+\.\s)/, '\\$1');
}

const MARKDOWN_TARGET_UNSAFE = new Set('()[]<>\\');

/**
 * A link target Markdown cannot misread: parentheses, brackets, angle brackets, backslashes, spaces and control
 * characters are percent-encoded, so a crafted URL stays one link (SA-20261223-08).
 */
export function markdownTarget(url: string): string {
  let out = '';
  for (const c of url) {
    const code = c.codePointAt(0) ?? 0;
    const unsafe = MARKDOWN_TARGET_UNSAFE.has(c) || code <= 0x20 || code === 0x7f || /\s/u.test(c);
    out += !unsafe
      ? c
      : code < 0x80
        ? `%${code.toString(16).toUpperCase().padStart(2, '0')}`
        : encodeURIComponent(c);
  }
  return out;
}

/** A safe link as `[display](target)`; any other link as plain text. */
function mdLink(link: ResolvedLink): string {
  return link.safe
    ? `[${escapeMarkdown(link.display)}](${markdownTarget(link.url)})`
    : escapeMarkdown(link.display);
}

export function renderMarkdown(cv: ResolvedCv): string {
  const md = escapeMarkdown;
  const out: string[] = [];
  const p = cv.profile;
  out.push(`# ${md(p.name)}`, '');
  if (p.headline) out.push(`**${md(p.headline)}**`, '');
  const contact = [
    p.location && md(p.location),
    p.phone && md(p.phone),
    p.email && mdLink(emailLink(p.email)),
    ...p.links.map(mdLink),
  ].filter((x): x is string => typeof x === 'string' && x !== '');
  if (contact.length) out.push(contact.join(' · '), '');

  for (const section of cv.sections) {
    out.push(`## ${md(section.title)}`, '');
    if (section.type === 'text') {
      for (const item of section.items) out.push(md(item.body || item.fields[0]?.text || ''), '');
    } else if (section.type === 'list' || section.type === 'tags') {
      for (const item of section.items)
        out.push(`- ${md(item.body || item.title || item.fields[0]?.text || '')}`);
      out.push('');
    } else if (isRated(section) && cv.ratingStyle === 'text') {
      for (const [label, names] of levelGroups(section))
        out.push(`- ${label ? `**${md(label)}:** ` : ''}${names.map(md).join(', ')}`);
      out.push('');
    } else if (section.type === 'ratedList') {
      for (const item of section.items) {
        const r =
          item.rating && cv.ratingStyle !== 'hidden' ? ` — ${item.rating.value}/${item.rating.max}` : '';
        out.push(`- ${md(ratedName(item))}${r}`);
      }
      out.push('');
    } else {
      for (const item of section.items) {
        const { primary, secondary } = entryHeading(item);
        out.push(`### ${md(primary)}${secondary ? ` — ${md(secondary)}` : ''}`);
        const meta = [item.location, item.dates].filter((x) => x !== '').map(md);
        if (meta.length) out.push(`*${meta.join(' · ')}*`);
        out.push('');
        if (item.body) out.push(md(item.body), '');
        for (const b of item.bullets) out.push(`- ${md(b)}`);
        if (item.bullets.length) out.push('');
        for (const t of item.tags) out.push(`**${md(t.label)}:** ${t.values.map(md).join(', ')}`, '');
        for (const d of item.details)
          out.push(
            `**${md(d.label)}:** ${d.url?.safe ? mdLink({ ...d.url, display: d.text }) : md(d.text)}`,
            '',
          );
      }
    }
    if (section.footnote) out.push(`*${md(section.footnote)}*`, '');
  }
  return `${out
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()}\n`;
}

// ---------------------------------------------------------------- ATS plain text

export function renderPlainText(cv: ResolvedCv): string {
  const out: string[] = [];
  const p = cv.profile;
  out.push(p.name);
  if (p.headline) out.push(p.headline);
  const contact = contactParts(cv);
  if (contact.length) out.push(contact.join(' | '));

  for (const section of cv.sections) {
    out.push('', section.title.toUpperCase());
    if (section.type === 'text') {
      for (const item of section.items) out.push(item.body || item.fields[0]?.text || '');
    } else if (section.type === 'list' || section.type === 'tags') {
      for (const item of section.items)
        out.push(`- ${item.body || item.title || item.fields[0]?.text || ''}`);
    } else if (isRated(section) && cv.ratingStyle !== 'hidden') {
      // Levels as words, never symbols.
      for (const [label, names] of levelGroups(section))
        out.push(label ? `${label}: ${names.join(', ')}` : names.join(', '));
    } else if (section.type === 'ratedList') {
      out.push(section.items.map(ratedName).join(', '));
    } else {
      section.items.forEach((item, index) => {
        if (index > 0) out.push('');
        const { primary, secondary } = entryHeading(item);
        if (secondary) out.push(secondary);
        out.push([primary, item.location].filter((x) => x !== '').join(' | '));
        if (item.dates) out.push(item.dates);
        if (item.body) out.push(item.body);
        for (const b of item.bullets) out.push(`- ${b}`);
        for (const t of item.tags) out.push(`${t.label}: ${t.values.join(', ')}`);
        for (const d of item.details) out.push(`${d.label}: ${d.url?.url ?? d.text}`);
      });
    }
    if (section.footnote) out.push(section.footnote);
  }
  return `${out.join('\n').trim()}\n`;
}
