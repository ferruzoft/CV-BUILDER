import { create } from 'zustand';
import { EXPORT_FORMATS, type ExportFormat } from '@core/export/formats';
import type { ThemePatch } from '@core/themes/manifest';
import { DEFAULT_VARIANT_ID } from '@core/variants/schema';
import type { CvApi } from '@shared/api';

type ThemesList = Awaited<ReturnType<CvApi['listThemes']>>;
export type ThemeSummary = ThemesList['themes'][number];
export type FontSummary = ThemesList['fonts'][number];
export type IconSummary = ThemesList['icons'][number];
type SaveResult = Awaited<ReturnType<CvApi['saveTheme']>>;

const STORAGE_KEY = 'cv-builder.outputSettings';

/**
 * Remembered between sessions on this machine only (theme, page size and file name template belong
 * to the variant, which is saved in the project).
 */
interface Persisted {
  /** The variant shown by the previews and preselected for export. */
  activeVariantId: string;
  format: ExportFormat;
}

const DEFAULTS: Persisted = { activeVariantId: DEFAULT_VARIANT_ID, format: 'pdf' };

/** Output settings saved by versions before variants (Phase 4), moved once into the first variant. */
export interface LegacyOutputSettings {
  themeId?: string;
  pageSize?: string;
  filenameTemplate?: string;
}

function load(): Persisted & { legacy: LegacyOutputSettings | null } {
  try {
    const raw = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<Persisted> &
      LegacyOutputSettings;
    const legacy: LegacyOutputSettings = {
      ...(typeof raw.themeId === 'string' ? { themeId: raw.themeId } : {}),
      ...(typeof raw.pageSize === 'string' ? { pageSize: raw.pageSize } : {}),
      ...(typeof raw.filenameTemplate === 'string' ? { filenameTemplate: raw.filenameTemplate } : {}),
    };
    return {
      activeVariantId:
        typeof raw.activeVariantId === 'string' ? raw.activeVariantId : DEFAULTS.activeVariantId,
      format: EXPORT_FORMATS.find((f) => f === raw.format) ?? DEFAULTS.format,
      legacy: Object.keys(legacy).length > 0 ? legacy : null,
    };
  } catch {
    return { ...DEFAULTS, legacy: null };
  }
}

/** Deep-merges two theme patches (colors and margins are merged key by key). */
export function mergePatch(a: ThemePatch, b: ThemePatch): ThemePatch {
  if (!a.tokens && !b.tokens) return { ...a, ...b };
  const colors =
    a.tokens?.colors || b.tokens?.colors ? { ...a.tokens?.colors, ...b.tokens?.colors } : undefined;
  const margins =
    a.tokens?.margins || b.tokens?.margins ? { ...a.tokens?.margins, ...b.tokens?.margins } : undefined;
  return {
    ...a,
    ...b,
    tokens: { ...a.tokens, ...b.tokens, ...(colors ? { colors } : {}), ...(margins ? { margins } : {}) },
  };
}

export type ThemeDraft = { themeId: string; patch: ThemePatch } | null;

interface OutputSettingsState extends Persisted {
  /** Pre-variant settings still to be moved into the first variant (see adoptLegacyOutputSettings). */
  legacy: LegacyOutputSettings | null;
  themes: ThemeSummary[];
  fonts: FontSummary[];
  /** The user's rating icons (ADR 0024). */
  icons: IconSummary[];
  themeErrors: { folder: string; message: string }[];
  /** Unsaved theme-editor changes (kept in memory; used by previews and exports of that theme). */
  draft: ThemeDraft;
  loadThemes: () => Promise<void>;
  update: (patch: Partial<Persisted>) => void;
  editDraft: (themeId: string, patch: ThemePatch) => void;
  discardDraft: () => void;
  /** Saves the draft of `themeId`; returns the saved theme's id. */
  saveTheme: (themeId: string, mode: 'update' | 'new', name?: string) => Promise<SaveResult>;
  deleteTheme: (themeId: string) => Promise<boolean>;
}

/** The unsaved editor changes for `themeId`, if any. */
export function draftFor(draft: ThemeDraft, themeId: string): ThemePatch | undefined {
  return draft?.themeId === themeId ? draft.patch : undefined;
}

/**
 * Settings shared by the previews, the Themes and the Export screens: the active variant, the export
 * format, the list of themes and the theme-editor draft.
 */
export const useOutputSettings = create<OutputSettingsState>()((set, get) => ({
  ...load(),
  themes: [],
  fonts: [],
  icons: [],
  themeErrors: [],
  draft: null,
  async loadThemes() {
    const { themes, fonts, icons, errors } = await window.cvApi.listThemes();
    set({ themes, fonts, icons, themeErrors: errors });
  },
  update(patch) {
    set(patch);
    const { activeVariantId, format } = get();
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ activeVariantId, format }));
  },
  editDraft(themeId, patch) {
    const base = draftFor(get().draft, themeId) ?? {};
    set({ draft: { themeId, patch: mergePatch(base, patch) } });
  },
  discardDraft() {
    set({ draft: null });
  },
  async saveTheme(themeId, mode, name) {
    const patch = draftFor(get().draft, themeId) ?? {};
    const result = await window.cvApi.saveTheme(
      name === undefined ? { themeId, patch, mode } : { themeId, patch, mode, name },
    );
    if (result.status === 'saved') {
      set({ draft: null });
      await get().loadThemes();
    }
    return result;
  },
  async deleteTheme(id) {
    const { ok } = await window.cvApi.deleteTheme(id);
    if (ok) {
      if (get().draft?.themeId === id) set({ draft: null });
      await get().loadThemes();
    }
    return ok;
  },
}));
