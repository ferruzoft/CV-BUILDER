/**
 * The small Markdown subset the user manual is written in (ADR 0027), parsed into a tree the app renders as
 * React elements — never as HTML, so nothing in a page can become markup or script. Dependency-free.
 *
 * Blocks: `#`–`###` headings, paragraphs, `-` and `1.` lists (one level; indented lines continue an item),
 * `>` notes, a paragraph that is only an image, and a paragraph that is only a link to one of the manual's videos
 * (`[caption](../videos/<lang>-<id>.mp4)`, ADR 0032: the app plays it there; elsewhere it stays a link). Inline: `**strong**`, `_emphasis_`, `` `code` ``, `[text](href)`.
 * Anything else is kept as plain text.
 */

export type Inline =
  | { type: 'text'; text: string }
  | { type: 'strong'; children: Inline[] }
  | { type: 'em'; children: Inline[] }
  | { type: 'code'; text: string }
  | { type: 'link'; href: string; children: Inline[] };

export type Block =
  | { type: 'heading'; level: 1 | 2 | 3; children: Inline[] }
  | { type: 'paragraph'; children: Inline[] }
  | { type: 'list'; ordered: boolean; items: Inline[][] }
  | { type: 'note'; children: Inline[] }
  | { type: 'image'; alt: string; src: string }
  | { type: 'video'; caption: string; src: string };

const INLINE = /`([^`]+)`|\*\*(.+?)\*\*|(?<![\w])_(.+?)_(?![\w])|\[([^\]]+)\]\(([^)\s]+)\)/g;

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const m of text.matchAll(INLINE)) {
    const at = m.index;
    if (at > last) out.push({ type: 'text', text: text.slice(last, at) });
    if (m[1] !== undefined) out.push({ type: 'code', text: m[1] });
    else if (m[2] !== undefined) out.push({ type: 'strong', children: parseInline(m[2]) });
    else if (m[3] !== undefined) out.push({ type: 'em', children: parseInline(m[3]) });
    else out.push({ type: 'link', href: m[5] ?? '', children: parseInline(m[4] ?? '') });
    last = at + m[0].length;
  }
  if (last < text.length) out.push({ type: 'text', text: text.slice(last) });
  return out;
}

/** The plain text of inlines (search, titles, alt text). */
export function inlineText(inlines: readonly Inline[]): string {
  return inlines
    .map((i) => (i.type === 'text' || i.type === 'code' ? i.text : inlineText(i.children)))
    .join('');
}

const IMAGE = /^!\[([^\]]*)\]\(([^)\s]+)\)$/;
const VIDEO = /^\[([^\]]+)\]\((\.\.\/videos\/[\w-]+\.mp4)\)$/;
const BULLET = /^(?:[-*]|(\d+)\.) (.*)$/;

export function parseMarkdown(source: string): Block[] {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let note: string[] = [];

  const flush = () => {
    if (paragraph.length > 0) {
      const text = paragraph.join(' ').trim();
      const image = IMAGE.exec(text);
      const video = VIDEO.exec(text);
      blocks.push(
        image
          ? { type: 'image', alt: image[1] ?? '', src: image[2] ?? '' }
          : video
            ? { type: 'video', caption: video[1] ?? '', src: video[2] ?? '' }
            : { type: 'paragraph', children: parseInline(text) },
      );
      paragraph = [];
    }
    if (list) {
      blocks.push({
        type: 'list',
        ordered: list.ordered,
        items: list.items.map((i) => parseInline(i.trim())),
      });
      list = null;
    }
    if (note.length > 0) {
      blocks.push({ type: 'note', children: parseInline(note.join(' ').trim()) });
      note = [];
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed === '') {
      flush();
      continue;
    }
    const heading = /^(#{1,3}) (.+)$/.exec(trimmed);
    if (heading && !line.startsWith(' ')) {
      flush();
      blocks.push({
        type: 'heading',
        level: (heading[1]?.length ?? 1) as 1 | 2 | 3,
        children: parseInline(heading[2] ?? ''),
      });
      continue;
    }
    if (trimmed.startsWith('> ') || trimmed === '>') {
      if (paragraph.length > 0 || list) flush();
      note.push(trimmed.slice(1).trim());
      continue;
    }
    const bullet = line.startsWith(' ') ? null : BULLET.exec(trimmed);
    if (bullet) {
      const ordered = bullet[1] !== undefined;
      if (paragraph.length > 0 || note.length > 0 || (list && list.ordered !== ordered)) flush();
      list ??= { ordered, items: [] };
      list.items.push(bullet[2] ?? '');
      continue;
    }
    if (list && line.startsWith(' ')) {
      // An indented line continues the last item.
      const lastItem = list.items.length - 1;
      list.items[lastItem] = `${list.items[lastItem] ?? ''} ${trimmed}`;
      continue;
    }
    if (list || note.length > 0) flush();
    paragraph.push(trimmed);
  }
  flush();
  return blocks;
}
