import { create } from 'zustand';
import { EXPORT_FORMATS, type ExportFormat } from '@core/export/formats';
import type { ThemePatch } from '@core/themes/manifest';
import {
  DEFAULT_FILENAME_TEMPLATE,
  DEFAULT_THEME_ID,
  PAGE_SIZES,
  type PageSize,
} from '@core/variants/schema';
import type { CvApi } from '@shared/api';

type ThemesList = Awaited<ReturnType<CvApi['listThemes']>>;
export type ThemeSummary = ThemesList['themes'][number];
export type FontSummary = ThemesList['fonts'][number];
type SaveResult = Awaited<ReturnType<CvApi['saveTheme']>>;

const STORAGE_KEY = 'cv-builder.outputSettings';

interface Persisted {
  themeId: string;
  pageSize: PageSize;
  format: ExportFormat;
  filenameTemplate: string;
}

const DEFAULTS: Persisted = {
  themeId: DEFAULT_THEME_ID,
  pageSize: 'A4',
  format: 'pdf',
  filenameTemplate: DEFAULT_FILENAME_TEMPLATE,
};

function load(): Persisted {
  try {
    const raw = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<Persisted>;
    return {
      themeId: typeof raw.themeId === 'string' ? raw.themeId : DEFAULTS.themeId,
      pageSize: PAGE_SIZES.find((p) => p === raw.pageSize) ?? DEFAULTS.pageSize,
      format: EXPORT_FORMATS.find((f) => f === raw.format) ?? DEFAULTS.format,
      filenameTemplate:
        typeof raw.filenameTemplate === 'string' && raw.filenameTemplate.trim() !== ''
          ? raw.filenameTemplate
          : DEFAULTS.filenameTemplate,
    };
  } catch {
    return DEFAULTS;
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

interface OutputSettingsState extends Persisted {
  themes: ThemeSummary[];
  fonts: FontSummary[];
  themeErrors: { folder: string; message: string }[];
  /** Unsaved theme-editor changes (kept in memory; used by preview and export). */
  draft: { themeId: string; patch: ThemePatch } | null;
  loadThemes: () => Promise<void>;
  update: (patch: Partial<Persisted>) => void;
  editDraft: (patch: ThemePatch) => void;
  discardDraft: () => void;
  saveTheme: (mode: 'update' | 'new', name?: string) => Promise<SaveResult>;
  deleteTheme: (themeId: string) => Promise<boolean>;
}

/** The draft patch for the selected theme, if any. */
export function selectThemePatch(s: Pick<OutputSettingsState, 'draft' | 'themeId'>): ThemePatch | undefined {
  return s.draft?.themeId === s.themeId ? s.draft.patch : undefined;
}

/**
 * Settings shared by the live preview, the Themes and the Export screens (theme, page size,
 * format, file name template) plus the theme-editor draft. Phase 5 turns these into saved variants.
 */
export const useOutputSettings = create<OutputSettingsState>()((set, get) => ({
  ...load(),
  themes: [],
  fonts: [],
  themeErrors: [],
  draft: null,
  async loadThemes() {
    const { themes, fonts, errors } = await window.cvApi.listThemes();
    const current = get().themeId;
    const themeId = themes.some((t) => t.id === current) ? current : (themes[0]?.id ?? DEFAULT_THEME_ID);
    set({ themes, fonts, themeErrors: errors, themeId });
  },
  update(patch) {
    set(patch);
    const { themeId, pageSize, format, filenameTemplate } = get();
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ themeId, pageSize, format, filenameTemplate }));
  },
  editDraft(patch) {
    const { draft, themeId } = get();
    const base = draft?.themeId === themeId ? draft.patch : {};
    set({ draft: { themeId, patch: mergePatch(base, patch) } });
  },
  discardDraft() {
    set({ draft: null });
  },
  async saveTheme(mode, name) {
    const { themeId } = get();
    const patch = selectThemePatch(get()) ?? {};
    const result = await window.cvApi.saveTheme(
      name === undefined ? { themeId, patch, mode } : { themeId, patch, mode, name },
    );
    if (result.status === 'saved') {
      set({ draft: null });
      await get().loadThemes();
      get().update({ themeId: result.themeId });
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
