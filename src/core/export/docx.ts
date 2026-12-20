/**
 * DOCX renderer: ResolvedCv + theme → a native Word document (not an HTML conversion).
 *
 * It mirrors the HTML renderer section by section (same display modes, hidden roles and reading
 * order) and takes its look from the theme manifest: tokens for colors, font, size and margins, and
 * the manifest's `docx` block for what the stylesheet says in CSS. Ratings are PNG pictures with
 * alternative text next to the skill name as real text. The bundled font is embedded.
 *
 * Layouts: `banner-header` is a shaded one-cell table. Sidebar layouts are a table with one
 * unsplittable row per main-column block, a shaded sidebar cell merged vertically over all rows and a
 * last splittable filler row (see the comment in renderDocx). The sidebar background ends where the
 * content ends on the last page; Word cannot stretch it to the page bottom (ADR 0012).
 */
import {
  AlignmentType,
  BorderStyle,
  CharacterSet,
  Document,
  ExternalHyperlink,
  ImageRun,
  LevelFormat,
  LineRuleType,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableBorders,
  TableCell,
  TableLayoutType,
  TableRow,
  TabStopType,
  TextRun,
  UnderlineType,
  VerticalAlignTable,
  VerticalMergeType,
  WidthType,
  type IParagraphOptions,
  type ParagraphChild,
} from 'docx';
import { propertiesFor } from '../metadata/propose';
import { itemName, ratedName } from '../render/html';
import { PAGE_DIMENSIONS_MM } from '../render/base-css';
import { ratingAltText } from '../render/rating-graphics';
import { ratingImage, type Deflate, type GraphicRatingStyle } from '../render/rating-raster';
import type { ResolvedCv, ResolvedItem, ResolvedLink, ResolvedSection } from '../resolver/types';
import { findFont } from '../themes/fonts';
import { defaultDisplay, type DisplayMode, type DocxStyle, type Theme } from '../themes/manifest';
import { finishDocx } from './docx-metadata';
import { cleanKeywords } from './pdf-metadata';

/** Font files of the theme font (regular is required to embed). */
export interface DocxFontFiles {
  regular: Uint8Array;
  bold?: Uint8Array;
  italic?: Uint8Array;
  boldItalic?: Uint8Array;
}

export interface DocxRenderOptions {
  /** zlib deflate for the rating pictures (`zlib.deflateSync` in main and tests). */
  deflate: Deflate;
  /** Theme font to embed; without it the document only names the font. */
  font?: DocxFontFiles;
  /** System font with the same metrics, declared as the fallback (`w:altName`). */
  fallbackFont?: string;
  now?: Date;
}

const TWIPS_PER_MM = 1440 / 25.4;
const twips = (mm: number) => Math.round(mm * TWIPS_PER_MM);
const halfPoints = (pt: number) => Math.round(pt * 2);
const ptTwips = (pt: number) => Math.round(pt * 20);

function hex(color: string): string {
  let h = color.replace(/^#/, '');
  if (h.length === 3 || h.length === 4) h = h.slice(0, 3).replace(/(.)/g, '$1$1');
  return h.slice(0, 6).toUpperCase();
}

const DEFAULT_SIZES = {
  name: 2.2,
  headline: 1.15,
  contact: 0.92,
  sectionTitle: 1.1,
  small: 0.85,
  sidebar: 1,
};
type Sizes = Record<keyof typeof DEFAULT_SIZES, number>;

/** Drops undefined values: docx options are typed with exact optional properties. */
function defined<T extends object>(value: T): { [K in keyof T]: Exclude<T[K], undefined> } {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as {
    [K in keyof T]: Exclude<T[K], undefined>;
  };
}

/** Rendering context: the region being written (main column, sidebar or banner) and its width. */
interface Ctx {
  cv: ResolvedCv;
  theme: Theme;
  docx: DocxStyle;
  /** Font size of body text in this region, in pt. */
  base: number;
  /** Text width of this region in twips (for right-aligned tab stops). */
  width: number;
  region: 'main' | 'sidebar' | 'banner';
  colors: {
    text: string;
    muted: string;
    accent: string;
    heading: string;
    rule: string;
    link: string;
    star: string;
    starEmpty: string;
  };
  images: Map<string, ReturnType<typeof ratingImage>>;
  deflate: Deflate;
  /** Natural line height of the theme font (see BundledFont.lineRatio). */
  lineRatio: number;
}

function themeColor(theme: Theme, key: string): string {
  const c = theme.manifest.tokens.colors as Record<string, string | undefined>;
  return hex(c[key] ?? c.text ?? '#000000');
}

function regionColors(theme: Theme, region: Ctx['region']): Ctx['colors'] {
  const c = theme.manifest.tokens.colors;
  const base = {
    text: hex(c.text),
    muted: hex(c.muted),
    accent: hex(c.accent),
    heading: hex(c.heading),
    rule: hex(c.rule),
    link: hex(c.link),
    star: hex(c.star),
    starEmpty: hex(c.starEmpty),
  };
  if (region === 'sidebar') {
    const text = hex(c.sidebarText ?? c.text);
    const accent = hex(c.sidebarAccent ?? c.accent);
    return { ...base, text, muted: text, accent, heading: accent, rule: accent, link: accent };
  }
  if (region === 'banner') {
    const text = hex(c.bannerText ?? c.text);
    return { ...base, text, muted: text, link: text, accent: hex(c.bannerAccent ?? c.accent) };
  }
  return base;
}

function sizes(ctx: Ctx): Sizes {
  const custom = ctx.docx.sizes ?? {};
  return {
    name: custom.name ?? DEFAULT_SIZES.name,
    headline: custom.headline ?? DEFAULT_SIZES.headline,
    contact: custom.contact ?? DEFAULT_SIZES.contact,
    sectionTitle: custom.sectionTitle ?? DEFAULT_SIZES.sectionTitle,
    small: custom.small ?? DEFAULT_SIZES.small,
    sidebar: custom.sidebar ?? DEFAULT_SIZES.sidebar,
  };
}

/** An almost invisible paragraph (Word needs one after a table and in empty cells). */
function tinyParagraph(): Paragraph {
  return new Paragraph({
    children: [new TextRun({ text: '', size: 2 })],
    spacing: { before: 0, after: 0, line: 20, lineRule: LineRuleType.EXACT },
  });
}

// ------------------------------------------------------------------ runs

interface RunStyle {
  bold?: boolean | undefined;
  italics?: boolean | undefined;
  color?: string | undefined;
  /** Font size in pt (default: the region's base size). */
  size?: number | undefined;
  allCaps?: boolean | undefined;
}

function run(ctx: Ctx, text: string, style: RunStyle = {}): TextRun {
  return new TextRun(
    defined({
      text,
      bold: style.bold,
      italics: style.italics,
      color: style.color ?? ctx.colors.text,
      size: halfPoints(style.size ?? ctx.base),
      allCaps: style.allCaps,
    }),
  );
}

function linkRun(ctx: Ctx, l: ResolvedLink, style: RunStyle = {}, text = l.display): ParagraphChild {
  if (!l.safe) return run(ctx, text, style);
  return new ExternalHyperlink({
    link: l.url,
    children: [
      new TextRun(
        defined({
          text,
          color: style.color ?? ctx.colors.link,
          size: halfPoints(style.size ?? ctx.base),
          bold: style.bold,
          underline: { type: UnderlineType.SINGLE },
        }),
      ),
    ],
  });
}

type ParaOptions = { [K in keyof Omit<IParagraphOptions, 'children'>]?: IParagraphOptions[K] | undefined };

function para(children: ParagraphChild[], options: ParaOptions = {}): Paragraph {
  return new Paragraph({ ...defined(options), children });
}

/** Right tab stop at the end of the region, for dates and ratings aligned to the right. */
function rightTab(ctx: Ctx) {
  return [{ type: TabStopType.RIGHT, position: ctx.width }];
}

function ratingRuns(ctx: Ctx, item: ResolvedItem): ParagraphChild[] {
  const rating = item.rating;
  const style = ctx.cv.ratingStyle;
  if (!rating || style === 'hidden') return [];
  if (style === 'text') {
    // With the text style, an item that already has a text level ("native", "B2") does not repeat it.
    if (item.level !== '' || !rating.levelLabel) return [];
    return [run(ctx, rating.levelLabel, { color: ctx.colors.muted })];
  }
  const icon = ctx.cv.ratingIcon;
  // The resolver never leaves `icon` without an icon; stars if it ever did.
  const graphic: GraphicRatingStyle = style === 'icon' && !icon ? 'stars' : style;
  const key = `${graphic}|${icon?.id ?? ''}|${String(rating.value)}|${String(rating.max)}|${ctx.colors.star}|${ctx.colors.starEmpty}`;
  let image = ctx.images.get(key);
  if (!image) {
    image = ratingImage(
      rating,
      graphic,
      { on: `#${ctx.colors.star}`, off: `#${ctx.colors.starEmpty}` },
      ctx.deflate,
      4,
      icon,
    );
    ctx.images.set(key, image);
  }
  const alt = ratingAltText(rating, graphic, ctx.cv.locale, icon);
  return [
    new ImageRun({
      type: 'png',
      data: image.png,
      transformation: { width: image.width, height: image.height },
      altText: { name: `rating-${graphic}`, title: alt, description: alt },
    }),
  ];
}

// ------------------------------------------------------------------ blocks

function sectionTitle(ctx: Ctx, title: string): Paragraph {
  const m = ctx.theme.manifest;
  const s = sizes(ctx);
  return para(
    [
      run(ctx, title, {
        bold: true,
        color: ctx.colors.heading,
        size: ctx.base * s.sectionTitle,
        allCaps: m.headings.uppercase,
      }),
    ],
    {
      keepNext: m.pageBreaks.keepHeadingWithContent,
      keepLines: true,
      spacing: { before: ptTwips(ctx.docx.spacing?.section ?? 9), after: ptTwips(4) },
      border:
        m.headings.rule === 'below'
          ? { bottom: { style: BorderStyle.SINGLE, size: 10, color: ctx.colors.rule, space: 1 } }
          : undefined,
    },
  );
}

function small(ctx: Ctx): number {
  return ctx.base * sizes(ctx).small;
}

function labelLine(ctx: Ctx, label: string, value: ParagraphChild[], muted = false): Paragraph {
  return para([run(ctx, `${label}: `, { bold: true, size: small(ctx) }), ...value], {
    keepLines: true,
    spacing: { before: ptTwips(muted ? 1 : 0) },
  });
}

function tagsLines(ctx: Ctx, item: ResolvedItem): Paragraph[] {
  return item.tags.map((t) =>
    labelLine(
      ctx,
      t.label,
      [run(ctx, t.values.join(', '), { color: ctx.colors.muted, size: small(ctx) })],
      true,
    ),
  );
}

function detailLines(ctx: Ctx, item: ResolvedItem, hide: ReadonlySet<string>): Paragraph[] {
  return item.details
    .filter((f) => !hide.has(f.role ?? ''))
    .map((f) =>
      labelLine(ctx, f.label, [
        f.url ? linkRun(ctx, f.url, { size: small(ctx) }) : run(ctx, f.text, { size: small(ctx) }),
      ]),
    );
}

function bullet(ctx: Ctx, text: string, after = 0): Paragraph {
  return para([run(ctx, text)], {
    numbering: { reference: ctx.region === 'sidebar' ? 'cv-bullet-sidebar' : 'cv-bullet', level: 0 },
    keepLines: true,
    spacing: { after: ptTwips(after) },
  });
}

function entryTitleStyle(ctx: Ctx, section: ResolvedSection): RunStyle {
  if (ctx.docx.plainTitleRoles?.includes(section.role)) return {};
  const t = ctx.docx.entryTitle ?? {};
  return {
    bold: t.bold ?? true,
    italics: t.italic ?? true,
    color: t.color
      ? ctx.region === 'main'
        ? themeColor(ctx.theme, t.color)
        : ctx.colors.accent
      : ctx.colors.accent,
  };
}

function entryDetailed(
  ctx: Ctx,
  section: ResolvedSection,
  item: ResolvedItem,
  hide: ReadonlySet<string>,
): Paragraph[] {
  const avoid = ctx.theme.manifest.pageBreaks.avoidInsideEntries;
  const hasOrg = item.organization !== '';
  const primary = hasOrg ? item.organization : item.title;
  const secondary = hasOrg ? item.title : item.subtitle;
  const head: ParagraphChild[] = [run(ctx, primary, { bold: true })];
  if (item.location && !hide.has('location'))
    head.push(run(ctx, ` | ${item.location}`, { color: ctx.colors.muted }));
  if (item.dates && !hide.has('period')) head.push(run(ctx, `\t${item.dates}`, { color: ctx.colors.muted }));
  const out = [
    para(head, {
      tabStops: rightTab(ctx),
      keepNext: avoid,
      keepLines: true,
      spacing: { before: ptTwips(ctx.docx.spacing?.entry ?? 5) },
    }),
  ];
  if (secondary)
    out.push(
      para([run(ctx, secondary, entryTitleStyle(ctx, section))], { keepNext: avoid, keepLines: true }),
    );
  if (item.body) out.push(para([run(ctx, item.body)], { alignment: align(ctx) }));
  out.push(...item.bullets.map((b) => bullet(ctx, b)));
  if (!hide.has('tags')) out.push(...tagsLines(ctx, item));
  if (item.url && !hide.has('url')) out.push(para([linkRun(ctx, item.url)]));
  out.push(...detailLines(ctx, item, hide));
  return out;
}

function entryCompact(ctx: Ctx, item: ResolvedItem, hide: ReadonlySet<string>): Paragraph[] {
  const hasOrg = item.organization !== '';
  const primary = hasOrg ? item.organization : item.title;
  const secondary = hasOrg ? item.title : item.subtitle;
  const text = [item.body, ...item.bullets].filter((t) => t !== '').join(' ');
  const head: ParagraphChild[] = [run(ctx, primary, { bold: true })];
  if (secondary) head.push(run(ctx, ` – ${secondary}`, { italics: true, color: ctx.colors.accent }));
  if (item.dates && !hide.has('period')) head.push(run(ctx, `\t${item.dates}`, { color: ctx.colors.muted }));
  const out = [
    para(head, {
      tabStops: rightTab(ctx),
      keepNext: text !== '',
      keepLines: true,
      spacing: { before: ptTwips(ctx.docx.spacing?.entry ?? 5) },
    }),
  ];
  if (text) out.push(para([run(ctx, text)], { alignment: align(ctx), keepLines: true }));
  return out;
}

function align(ctx: Ctx) {
  return ctx.docx.paragraphAlign === 'justify' ? AlignmentType.JUSTIFIED : AlignmentType.LEFT;
}

function grid(ctx: Ctx, section: ResolvedSection): Table {
  const gap = ptTwips(18);
  const half = Math.floor(ctx.width / 2);
  const cellCtx: Ctx = { ...ctx, width: half - gap };
  const rows: TableRow[] = [];
  for (let i = 0; i < section.items.length; i += 2) {
    const pair = section.items.slice(i, i + 2);
    rows.push(
      new TableRow({
        cantSplit: true,
        children: [0, 1].map((col) => {
          const item = pair[col];
          const children = item
            ? [
                para([run(cellCtx, ratedName(item)), run(cellCtx, '\t'), ...ratingRuns(cellCtx, item)], {
                  tabStops: rightTab(cellCtx),
                  keepLines: true,
                  spacing: { after: ptTwips(ctx.docx.spacing?.item ?? 1) },
                }),
              ]
            : [para([])];
          return new TableCell({
            width: { size: half, type: WidthType.DXA },
            margins:
              col === 0
                ? { left: 0, right: gap, top: 0, bottom: 0 }
                : { left: gap, right: 0, top: 0, bottom: 0 },
            verticalAlign: VerticalAlignTable.CENTER,
            children,
          });
        }),
      }),
    );
  }
  return new Table({
    rows,
    width: { size: half * 2, type: WidthType.DXA },
    columnWidths: [half, half],
    layout: TableLayoutType.FIXED,
    borders: TableBorders.NONE,
  });
}

type Block = (Paragraph | Table)[];

/**
 * A section body as units that should not be split across pages: one per entry for entry lists,
 * the whole body otherwise. Sidebar layouts put each unit in its own unsplittable table row.
 */
function sectionUnits(ctx: Ctx, section: ResolvedSection, display: DisplayMode): Block[] {
  const style = ctx.theme.manifest.sections[section.role] ?? {};
  const hide = new Set(style.hideRoles ?? []);
  switch (display) {
    case 'detailed':
      return section.items.map((i) => entryDetailed(ctx, section, i, hide));
    case 'compact':
      return section.items.map((i) => entryCompact(ctx, i, hide));
    default:
      return [sectionBody(ctx, section, display)];
  }
}

function sectionBody(ctx: Ctx, section: ResolvedSection, display: DisplayMode): Block {
  const style = ctx.theme.manifest.sections[section.role] ?? {};
  const useShort = style.useShortTitle ?? false;
  const item = ctx.docx.spacing?.item ?? 1;
  switch (display) {
    case 'detailed':
    case 'compact':
      return sectionUnits(ctx, section, display).flat();
    case 'paragraph':
      return section.items.map((i) =>
        para([run(ctx, i.body || itemName(i, false))], { alignment: align(ctx) }),
      );
    case 'bullets':
      return section.items.map((i) =>
        bullet(ctx, itemName(i, useShort), ctx.region === 'sidebar' ? item : 0),
      );
    case 'lines':
      return section.items.map((i) => {
        const name = i.title || i.fields[0]?.text || '';
        const value: ParagraphChild[] = i.url
          ? [linkRun(ctx, i.url)]
          : i.details[0]?.text
            ? [run(ctx, i.details[0].text)]
            : [];
        return para([run(ctx, name, { bold: true }), ...(value.length ? [run(ctx, ': '), ...value] : [])]);
      });
    case 'levels': {
      const groups = new Map<string, { label: string; top: number; names: string[] }>();
      for (const i of section.items) {
        const key = i.rating?.levelId ?? '';
        const group = groups.get(key) ?? { label: i.rating?.levelLabel ?? '', top: -1, names: [] };
        group.names.push(ratedName(i));
        group.top = Math.max(group.top, i.rating?.value ?? -1);
        groups.set(key, group);
      }
      return [...groups.values()]
        .sort((a, b) => b.top - a.top)
        .map((g) =>
          para(
            [
              ...(g.label ? [run(ctx, `${g.label}: `, { bold: true, color: ctx.colors.accent })] : []),
              run(ctx, g.names.join(' · ')),
            ],
            { keepLines: true, spacing: { before: ptTwips(item) } },
          ),
        );
    }
    case 'inline': {
      const sep = style.separator ?? ctx.theme.manifest.header.contactSeparator;
      const children: ParagraphChild[] = [];
      section.items.forEach((i, n) => {
        if (n > 0) children.push(run(ctx, sep === ' ' ? '   ' : sep));
        children.push(run(ctx, ratedName(i), { bold: ctx.docx.boldInlineNames }));
        const rating = ratingRuns(ctx, i);
        if (rating.length) children.push(run(ctx, ' '), ...rating);
      });
      return [para(children)];
    }
    case 'grid':
      return [grid(ctx, section)];
    case 'stacked':
      return section.items.flatMap((i) => {
        const rating = ratingRuns(ctx, i);
        return [
          para([run(ctx, ratedName(i))], {
            keepNext: rating.length > 0,
            keepLines: true,
            spacing: { after: rating.length ? 0 : ptTwips(item) },
          }),
          ...(rating.length
            ? [para(rating, { keepLines: true, spacing: { before: ptTwips(1), after: ptTwips(item) } })]
            : []),
        ];
      });
  }
}

/** A section as blocks: the title travels with the first unit, the footnote with the last. */
function sectionBlocks(ctx: Ctx, s: ResolvedSection): Block[] {
  const display = ctx.theme.manifest.sections[s.role]?.display ?? defaultDisplay(s.type, ctx.cv.ratingStyle);
  const units = sectionUnits(ctx, s, display);
  const blocks = units.length ? units.map((u) => [...u]) : [[]];
  blocks[0]?.unshift(sectionTitle(ctx, s.title));
  if (s.footnote) {
    blocks[blocks.length - 1]?.push(
      para([run(ctx, s.footnote, { color: ctx.colors.muted, size: small(ctx) })], {
        spacing: { before: ptTwips(2) },
      }),
    );
  }
  return blocks;
}

function section(ctx: Ctx, s: ResolvedSection): Block {
  return sectionBlocks(ctx, s).flat();
}

// ------------------------------------------------------------------ header

function contactItems(ctx: Ctx, style: RunStyle): ParagraphChild[][] {
  const p = ctx.cv.profile;
  const items: ParagraphChild[][] = [];
  if (p.location) items.push([run(ctx, p.location, style)]);
  if (p.phone) items.push([run(ctx, p.phone, style)]);
  if (p.email) {
    items.push([
      linkRun(
        ctx,
        { label: 'email', url: `mailto:${p.email}`, display: p.email, safe: !/\s/.test(p.email) },
        { size: style.size, color: ctx.colors.link },
      ),
    ]);
  }
  for (const l of p.links) items.push([linkRun(ctx, l, { size: style.size })]);
  return items;
}

function headerBlocks(ctx: Ctx): (Paragraph | Table)[] {
  const m = ctx.theme.manifest;
  const p = ctx.cv.profile;
  const s = sizes(ctx);
  const headlineStyle = ctx.docx.headline ?? {};
  const headlineColor = headlineStyle.color
    ? ctx.region === 'main'
      ? themeColor(ctx.theme, headlineStyle.color)
      : ctx.region === 'banner'
        ? hex(m.tokens.colors.bannerAccent ?? m.tokens.colors.accent)
        : ctx.colors.text
    : ctx.colors.accent;
  const out: (Paragraph | Table)[] = [
    para(
      [
        run(ctx, p.name, {
          bold: true,
          size: ctx.base * s.name,
          color: ctx.region === 'main' ? ctx.colors.heading : ctx.colors.text,
        }),
      ],
      {
        keepNext: true,
        spacing: { line: Math.round((240 * 1.1) / ctx.lineRatio), lineRule: LineRuleType.AUTO },
      },
    ),
  ];
  if (p.headline) {
    if (m.header.splitHeadline && p.headlineParts.length > 1) {
      p.headlineParts.forEach((part, i) => {
        out.push(
          para(
            [
              run(
                ctx,
                part,
                i === 0
                  ? { bold: true, color: ctx.colors.accent, size: ctx.base * s.headline }
                  : { color: headlineColor, size: ctx.base * s.headline, bold: headlineStyle.bold },
              ),
            ],
            {
              keepNext: true,
              spacing: { before: i === 0 ? ptTwips(4) : 0 },
            },
          ),
        );
      });
    } else {
      out.push(
        para(
          [
            run(ctx, p.headline, {
              bold: headlineStyle.bold,
              color: headlineColor,
              size: ctx.base * s.headline,
            }),
          ],
          { keepNext: true, spacing: { before: ptTwips(1) } },
        ),
      );
    }
  }
  const contactSize = ctx.base * s.contact;
  if (m.header.contact === 'section') {
    const items = contactItems(ctx, { size: ctx.base });
    if (items.length) {
      const title = m.header.contactTitle;
      const heading =
        title?.[ctx.cv.locale] ?? title?.[ctx.cv.locale.split('-')[0] ?? ''] ?? title?.en ?? 'Contact';
      out.push(sectionTitle(ctx, heading), ...items.map((children) => para(children, { keepLines: true })));
    }
  } else {
    const items = contactItems(ctx, {
      size: contactSize,
      color: ctx.region === 'main' ? ctx.colors.muted : ctx.colors.text,
    });
    if (items.length) {
      const sep = m.header.contactSeparator;
      const children: ParagraphChild[] = [];
      items.forEach((item, i) => {
        if (i > 0)
          children.push(
            run(ctx, sep, {
              size: contactSize,
              color: ctx.region === 'main' ? ctx.colors.muted : ctx.colors.text,
            }),
          );
        children.push(...item);
      });
      out.push(
        para(children, {
          spacing: { before: ptTwips(3), after: ctx.docx.headerRule ? ptTwips(2) : 0 },
          border: ctx.docx.headerRule
            ? { bottom: { style: BorderStyle.SINGLE, size: 12, color: ctx.colors.accent, space: 5 } }
            : undefined,
        }),
      );
    }
  }
  return out;
}

// ------------------------------------------------------------------ document

function padding(docx: DocxStyle) {
  const p = docx.padding ?? {};
  return {
    top: ptTwips(p.top ?? 9),
    right: ptTwips(p.right ?? 12),
    bottom: ptTwips(p.bottom ?? 9),
    left: ptTwips(p.left ?? 12),
  };
}

export async function renderDocx(
  cv: ResolvedCv,
  theme: Theme,
  options: DocxRenderOptions,
): Promise<Uint8Array> {
  const m = theme.manifest;
  const docx = m.docx ?? {};
  const page = PAGE_DIMENSIONS_MM[cv.pageSize];
  const margins = m.tokens.margins;
  const contentWidth = twips(page.width - margins.left - margins.right);
  const images = new Map<string, ReturnType<typeof ratingImage>>();
  const lineRatio = findFont(m.font)?.lineRatio ?? 1.15;
  const make = (region: Ctx['region'], width: number): Ctx => ({
    cv,
    theme,
    docx,
    base: m.tokens.fontSize * (region === 'sidebar' ? (docx.sizes?.sidebar ?? 1) : 1),
    width,
    region,
    colors: regionColors(theme, region),
    images,
    deflate: options.deflate,
    lineRatio,
  });

  const placement = (s: ResolvedSection) => m.sections[s.role]?.placement ?? 'main';
  const sidebarLayout = m.layout === 'sidebar-left' || m.layout === 'sidebar-right';
  const mainSections = cv.sections.filter((s) => !sidebarLayout || placement(s) === 'main');
  const sideSections = sidebarLayout ? cv.sections.filter((s) => placement(s) === 'sidebar') : [];

  let body: (Paragraph | Table)[];
  if (sidebarLayout) {
    const pad = padding(docx);
    const gap = twips(6);
    const sideWidth = twips(m.tokens.sidebarWidth ?? 70);
    const mainWidth = contentWidth - sideWidth;
    const side = make('sidebar', sideWidth - pad.left - pad.right);
    const main = make('main', mainWidth - gap);
    const shading = {
      fill: hex(m.tokens.colors.sidebarBackground ?? '#ffffff'),
      type: ShadingType.CLEAR,
      color: 'auto',
    };
    // Word ignores "keep with next" inside a table cell once its row breaks across pages, so the
    // main column is one unsplittable row per block (a heading travels with its first entry) and
    // the sidebar is one cell merged vertically over all rows. A last, splittable filler row takes
    // whatever sidebar content is left, so a sidebar longer than the main column still flows.
    const blocks: Block[] = [...mainSections.flatMap((s) => sectionBlocks(main, s)), []];
    const rows = blocks.map((block, i) => {
      const filler = i === blocks.length - 1;
      const sideCell = new TableCell({
        width: { size: sideWidth, type: WidthType.DXA },
        shading,
        verticalMerge: i === 0 ? VerticalMergeType.RESTART : VerticalMergeType.CONTINUE,
        // The bottom padding would count in the first row only (and push the main column down),
        // so it becomes space after the sidebar's last paragraph instead.
        ...(i === 0 ? { margins: { ...pad, bottom: 0 } } : {}),
        children:
          i === 0
            ? [
                ...headerBlocks(side),
                ...sideSections.flatMap((s) => section(side, s)),
                new Paragraph({
                  spacing: { before: pad.bottom, after: 0, line: 20, lineRule: LineRuleType.EXACT },
                }),
              ]
            : [tinyParagraph()],
      });
      const top = i === 0 ? ptTwips(14) : 0;
      const mainCell = new TableCell({
        width: { size: mainWidth, type: WidthType.DXA },
        margins:
          m.layout === 'sidebar-left'
            ? { left: gap, right: 0, top, bottom: 0 }
            : { left: 0, right: gap, top, bottom: 0 },
        children: block.length ? block : [tinyParagraph()],
      });
      return new TableRow({
        cantSplit: !filler,
        children: m.layout === 'sidebar-left' ? [sideCell, mainCell] : [mainCell, sideCell],
      });
    });
    body = [
      new Table({
        rows,
        width: { size: contentWidth, type: WidthType.DXA },
        columnWidths: m.layout === 'sidebar-left' ? [sideWidth, mainWidth] : [mainWidth, sideWidth],
        layout: TableLayoutType.FIXED,
        borders: TableBorders.NONE,
      }),
      // Word requires a paragraph after a table at the end of the body; keep it tiny.
      tinyParagraph(),
    ];
  } else if (m.layout === 'banner-header') {
    const pad = padding(docx);
    const banner = make('banner', contentWidth - pad.left - pad.right);
    const main = make('main', contentWidth);
    body = [
      new Table({
        rows: [
          new TableRow({
            cantSplit: true,
            children: [
              new TableCell({
                width: { size: contentWidth, type: WidthType.DXA },
                shading: {
                  fill: hex(m.tokens.colors.bannerBackground ?? '#ffffff'),
                  type: ShadingType.CLEAR,
                  color: 'auto',
                },
                margins: pad,
                children: headerBlocks(banner),
              }),
            ],
          }),
        ],
        width: { size: contentWidth, type: WidthType.DXA },
        columnWidths: [contentWidth],
        layout: TableLayoutType.FIXED,
        borders: TableBorders.NONE,
      }),
      ...mainSections.flatMap((s) => section(main, s)),
    ];
  } else {
    const main = make('main', contentWidth);
    body = [...headerBlocks(main), ...mainSections.flatMap((s) => section(main, s))];
  }

  const meta = cv.metadata;
  const bulletLevel = (color: string) => ({
    level: 0,
    format: LevelFormat.BULLET,
    text: '•',
    alignment: AlignmentType.LEFT,
    style: {
      paragraph: { indent: { left: ptTwips(12), hanging: ptTwips(9) } },
      run: { color },
    },
  });
  const font = options.font;
  const document = new Document({
    title: meta.title,
    subject: meta.subject,
    creator: meta.author,
    keywords: cleanKeywords(meta.keywords).join(', '),
    description: meta.description,
    lastModifiedBy: meta.author,
    revision: 1,
    customProperties: propertiesFor(meta, 'docx')
      .filter((p) => p.key.trim() !== '')
      .map((p) => ({ name: p.key.trim(), value: p.value })),
    ...(font
      ? {
          fonts: [
            defined({
              name: m.font,
              // docx types these as Buffer; it only reads the bytes.
              data: font.regular as Buffer,
              bold: font.bold as Buffer | undefined,
              italic: font.italic as Buffer | undefined,
              boldItalic: font.boldItalic as Buffer | undefined,
              characterSet: CharacterSet.ANSI,
            }),
          ],
        }
      : {}),
    styles: {
      default: {
        document: {
          run: {
            font: m.font,
            size: halfPoints(m.tokens.fontSize),
            color: hex(m.tokens.colors.text),
            language: { value: cv.locale },
          },
          paragraph: {
            spacing: {
              line: Math.round((240 * m.tokens.lineHeight) / lineRatio),
              lineRule: LineRuleType.AUTO,
              before: 0,
              after: 0,
            },
          },
        },
      },
    },
    numbering: {
      config: [
        { reference: 'cv-bullet', levels: [bulletLevel(hex(m.tokens.colors.text))] },
        {
          reference: 'cv-bullet-sidebar',
          levels: [bulletLevel(hex(m.tokens.colors.sidebarText ?? m.tokens.colors.text))],
        },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: twips(page.width), height: twips(page.height) },
            margin: {
              top: twips(margins.top),
              right: twips(margins.right),
              bottom: twips(margins.bottom),
              left: twips(margins.left),
              header: twips(Math.min(margins.top, 12)),
              footer: twips(Math.min(margins.bottom, 12)),
            },
          },
        },
        children: body,
      },
    ],
  });
  const packed = await Packer.pack(document, 'uint8array');
  return finishDocx(packed, meta, {
    now: options.now ?? new Date(),
    font: m.font,
    fallbackFont: options.fallbackFont,
  });
}
