import { create } from 'zustand';
import { EXPORT_FORMATS, type ExportFormat } from '@core/export/formats';
import {
  DEFAULT_FILENAME_TEMPLATE,
  DEFAULT_THEME_ID,
  PAGE_SIZES,
  type PageSize,
} from '@core/variants/schema';
import type { CvApi } from '@shared/api';

type ThemeSummary = Awaited<ReturnType<CvApi['listThemes']>>['themes'][number];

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

interface OutputSettingsState extends Persisted {
  themes: ThemeSummary[];
  themeErrors: { folder: string; message: string }[];
  loadThemes: () => Promise<void>;
  update: (patch: Partial<Persisted>) => void;
}

/**
 * Settings shared by the live preview and the Export screen (theme, page size, format,
 * file name template). Phase 5 turns these into saved variants.
 */
export const useOutputSettings = create<OutputSettingsState>()((set, get) => ({
  ...load(),
  themes: [],
  themeErrors: [],
  async loadThemes() {
    const { themes, errors } = await window.cvApi.listThemes();
    const themeId = themes.some((t) => t.id === get().themeId)
      ? get().themeId
      : (themes[0]?.id ?? DEFAULT_THEME_ID);
    set({ themes, themeErrors: errors, themeId });
  },
  update(patch) {
    set(patch);
    const { themeId, pageSize, format, filenameTemplate } = get();
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ themeId, pageSize, format, filenameTemplate }));
  },
}));
