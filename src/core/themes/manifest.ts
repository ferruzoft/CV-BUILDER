/**
 * THEME = declarative package (a folder): manifest.json (this schema) + a stylesheet.
 * The HTML renderer produces the same semantic structure for every theme; the manifest picks
 * layout, tokens and a DISPLAY MODE per section role, and the stylesheet styles the classes.
 * New themes are added by copying a folder (built-in `themes/` or `<userData>/themes/`).
 */
import { z } from 'zod';
import { idSchema, localizedTextSchema, type SectionType } from '../model/schema';
import { RATING_STYLES } from '../variants/schema';

export const LAYOUTS = ['single-column', 'sidebar-left', 'sidebar-right', 'banner-header'] as const;
export type Layout = (typeof LAYOUTS)[number];

/**
 * How a section is laid out:
 *  paragraph · bullets · lines       → text, list, keyValue, links
 *  detailed · compact                 → entries (rich block / one-line header + text)
 *  levels · inline · grid · stacked   → ratedList (grouped by text level / one line / 2 columns / name over rating)
 */
export const DISPLAY_MODES = [
  'paragraph',
  'bullets',
  'lines',
  'detailed',
  'compact',
  'levels',
  'inline',
  'grid',
  'stacked',
] as const;
export type DisplayMode = (typeof DISPLAY_MODES)[number];

const color = z.string().regex(/^#[0-9a-fA-F]{3,8}$/, 'Use a hex color like #1f3a68');
const mm = z.number().min(0).max(60);

export const sectionStyleSchema = z.strictObject({
  display: z.enum(DISPLAY_MODES).optional(),
  placement: z.enum(['main', 'sidebar']).optional(),
  /** Heading used by this theme while the section still has its default title. */
  titleAlias: localizedTextSchema.optional(),
  /** Prefer the item's short title (role `shortTitle`) when present. */
  useShortTitle: z.boolean().optional(),
  /** Field roles not shown by this theme in this section (e.g. education location). */
  hideRoles: z.array(z.string()).optional(),
  /** Separator between items of the `inline` display (default: the header contact separator). */
  separator: z.string().max(8).optional(),
});
export type SectionStyle = z.infer<typeof sectionStyleSchema>;

export const themeManifestSchema = z.strictObject({
  schemaVersion: z.literal(1),
  id: idSchema,
  name: localizedTextSchema,
  description: localizedTextSchema.optional(),
  version: z.string(),
  layout: z.enum(LAYOUTS),
  ratingStyle: z.enum(RATING_STYLES),
  /** Must be a bundled font family (see fonts.ts). */
  font: z.string(),
  tokens: z.strictObject({
    fontSize: z.number().min(7).max(16),
    lineHeight: z.number().min(1).max(2),
    colors: z.strictObject({
      text: color,
      muted: color,
      accent: color,
      heading: color,
      rule: color,
      link: color,
      star: color,
      starEmpty: color,
      sidebarBackground: color.optional(),
      sidebarText: color.optional(),
      sidebarAccent: color.optional(),
      bannerBackground: color.optional(),
      bannerText: color.optional(),
      bannerAccent: color.optional(),
    }),
    margins: z.strictObject({ top: mm, right: mm, bottom: mm, left: mm }),
    /** Sidebar width in mm (sidebar layouts). */
    sidebarWidth: z.number().min(30).max(120).optional(),
  }),
  header: z.strictObject({
    contactSeparator: z.string().max(5),
    /** Show the headline split on " · " in separate lines. */
    splitHeadline: z.boolean(),
    /** `inline`: one contact line under the headline; `section`: a titled list (sidebar themes). */
    contact: z.enum(['inline', 'section']).optional(),
    contactTitle: localizedTextSchema.optional(),
  }),
  headings: z.strictObject({
    uppercase: z.boolean(),
    rule: z.enum(['none', 'below']),
  }),
  pageBreaks: z.strictObject({
    avoidInsideEntries: z.boolean(),
    keepHeadingWithContent: z.boolean(),
  }),
  /** Style by section role (`skills`, `experience`…); custom sections use defaults by type. */
  sections: z.record(z.string(), sectionStyleSchema),
  stylesheet: z.string().regex(/^[\w.-]+\.css$/),
});
export type ThemeManifest = z.infer<typeof themeManifestSchema>;

/** A loaded theme: manifest + stylesheet text. */
export interface Theme {
  manifest: ThemeManifest;
  css: string;
  source: 'builtin' | 'user';
  /** Folder the theme was loaded from (main process only). */
  dir?: string;
}

export const COLOR_KEYS = [
  'text',
  'muted',
  'accent',
  'heading',
  'rule',
  'link',
  'star',
  'starEmpty',
  'sidebarBackground',
  'sidebarText',
  'sidebarAccent',
  'bannerBackground',
  'bannerText',
  'bannerAccent',
] as const;
export type ColorKey = (typeof COLOR_KEYS)[number];

/**
 * What the theme editor can change. Applied on top of a manifest with `applyThemePatch`, which
 * re-validates the result, so a patch can never produce an invalid theme.
 */
export const themePatchSchema = z.strictObject({
  font: z.string().optional(),
  ratingStyle: z.enum(RATING_STYLES).optional(),
  tokens: z
    .strictObject({
      fontSize: z.number().optional(),
      lineHeight: z.number().optional(),
      colors: z.partialRecord(z.enum(COLOR_KEYS), color).optional(),
      margins: z.strictObject({ top: mm, right: mm, bottom: mm, left: mm }).partial().optional(),
      sidebarWidth: z.number().optional(),
    })
    .optional(),
});
export type ThemePatch = z.infer<typeof themePatchSchema>;

export function applyThemePatch(manifest: ThemeManifest, patch: ThemePatch): ThemeManifest {
  const t = manifest.tokens;
  const p = patch.tokens ?? {};
  return themeManifestSchema.parse({
    ...manifest,
    ...(patch.font !== undefined ? { font: patch.font } : {}),
    ...(patch.ratingStyle !== undefined ? { ratingStyle: patch.ratingStyle } : {}),
    tokens: {
      ...t,
      ...(p.fontSize !== undefined ? { fontSize: p.fontSize } : {}),
      ...(p.lineHeight !== undefined ? { lineHeight: p.lineHeight } : {}),
      ...(p.sidebarWidth !== undefined ? { sidebarWidth: p.sidebarWidth } : {}),
      colors: { ...t.colors, ...p.colors },
      margins: { ...t.margins, ...p.margins },
    },
  });
}

export function defaultDisplay(type: SectionType, ratingStyle: string): DisplayMode {
  switch (type) {
    case 'text':
      return 'paragraph';
    case 'list':
      return 'bullets';
    case 'entries':
      return 'detailed';
    case 'ratedList':
      return ratingStyle === 'text' ? 'levels' : 'grid';
    case 'tags':
      return 'inline';
    case 'keyValue':
    case 'links':
      return 'lines';
  }
}
