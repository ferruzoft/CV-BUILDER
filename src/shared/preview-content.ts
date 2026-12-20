/**
 * What the preview window shows (D17, ADR 0025), as a pure function of the main window's state, so it is unit
 * tested without the stores.
 */
import type { CvDocument } from '@core/model/schema';
import type { ThemePatch } from '@core/themes/manifest';
import { findVariant } from '@core/variants/operations';
import { defaultVariant, inLocale } from '@core/variants/schema';
import type { PreviewWindowContent } from './ipc-contract';
import { isUiLanguage } from './preferences';

/**
 * Where the window's content comes from: what the screen it was opened from shows. `origin` names that screen;
 * while the window shows it, the screen keeps the source up to date (another compared variant, another
 * language). `variantId: null` follows the active variant, `locale: null` the editor's content language.
 */
export type PreviewSource =
  | { origin: string; kind: 'single'; variantId: string | null; locale: string | null }
  | { origin: string; kind: 'compare'; variantIds: [string, string]; locale: string };

/** The editor and the Themes screen: the active variant in the content language being edited. */
export const FOLLOW_ACTIVE: PreviewSource = {
  origin: 'active',
  kind: 'single',
  variantId: null,
  locale: null,
};

export interface PreviewInputs {
  doc: CvDocument | null;
  activeId: string;
  editLocale: string;
  /** The theme editor's unsaved changes. */
  draft: { themeId: string; patch: ThemePatch } | null;
  source: PreviewSource;
  language: string;
}

export function previewContent(inputs: PreviewInputs): PreviewWindowContent {
  const { doc, activeId, editLocale, draft, source } = inputs;
  const language = isUiLanguage(inputs.language) ? inputs.language : 'es';
  if (!doc) return { title: '', language, panes: [] };
  const active = findVariant(doc, activeId) ?? doc.variants[0] ?? defaultVariant(doc.locales.default);
  // A variant deleted meanwhile: the active one instead (and a comparison keeps what is left of it).
  const wanted =
    source.kind === 'compare'
      ? source.variantIds.map((id) => findVariant(doc, id)).filter((v) => v !== undefined)
      : [source.variantId === null ? active : (findVariant(doc, source.variantId) ?? active)];
  const variants = wanted.length > 0 ? wanted : [active];
  const requested = source.locale ?? editLocale;
  const locale = doc.locales.available.includes(requested) ? requested : doc.locales.default;
  const panes = variants.map((v) => {
    const variant = inLocale(v, locale);
    const themePatch = draft?.themeId === variant.themeId ? draft.patch : undefined;
    return { title: `${v.name} · ${locale}`, document: doc, variant, ...(themePatch ? { themePatch } : {}) };
  });
  return { title: panes.map((p) => p.title).join(' ↔ '), language, panes };
}
