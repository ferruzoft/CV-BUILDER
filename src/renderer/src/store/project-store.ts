import { create } from 'zustand';
import type { CvDocument } from '@core/model/schema';

export const AUTOSAVE_DELAY_MS = 600;

export type SaveStatus = 'saved' | 'pending' | 'saving' | 'error';
export type Phase = 'loading' | 'welcome' | 'error' | 'ready';
export type Selection = { kind: 'profile' } | { kind: 'section'; sectionId: string };

export interface FocusTarget {
  sectionId?: string;
  itemId?: string;
  fieldId?: string;
  index?: number;
  /** Changes on every request so the same target can be focused twice. */
  nonce: number;
}

export interface Notice {
  kind: 'info' | 'error';
  key: string;
  params?: Record<string, string | number>;
}

interface ProjectState {
  phase: Phase;
  document: CvDocument | null;
  seedCandidate: string | null;
  loadError: { reason: string; message: string } | null;
  notice: Notice | null;
  saveStatus: SaveStatus;
  saveError: string | null;
  lastSavedAt: string | null;
  editLocale: string;
  selection: Selection;
  focus: FocusTarget | null;

  init: () => Promise<void>;
  /** Applies a pure document operation and schedules an autosave. */
  apply: (operation: (doc: CvDocument) => CvDocument) => void;
  flush: () => Promise<void>;
  importProject: (source: 'dialog' | 'seedCandidate') => Promise<void>;
  createEmpty: () => Promise<void>;
  setEditLocale: (locale: string) => void;
  select: (selection: Selection) => void;
  focusOn: (target: Omit<FocusTarget, 'nonce'>) => void;
  dismissNotice: () => void;
}

let timer: ReturnType<typeof setTimeout> | null = null;
let inFlight: Promise<void> | null = null;

function clearTimer(): void {
  if (timer !== null) clearTimeout(timer);
  timer = null;
}

export const useProjectStore = create<ProjectState>()((set, get) => {
  /** Saves the current document; if it changes while saving, saves again. */
  async function saveNow(): Promise<void> {
    clearTimer();
    if (inFlight) await inFlight;
    const doc = get().document;
    if (!doc || get().saveStatus === 'saved') return;
    set({ saveStatus: 'saving' });
    inFlight = (async () => {
      try {
        const { savedAt } = await window.cvApi.saveProject(doc);
        const stillCurrent = get().document === doc;
        set({ saveStatus: stillCurrent ? 'saved' : 'pending', lastSavedAt: savedAt, saveError: null });
        if (!stillCurrent) schedule();
      } catch (error) {
        set({ saveStatus: 'error', saveError: error instanceof Error ? error.message : String(error) });
      } finally {
        inFlight = null;
      }
    })();
    await inFlight;
  }

  function schedule(): void {
    clearTimer();
    timer = setTimeout(() => void saveNow(), AUTOSAVE_DELAY_MS);
  }

  function openDocument(document: CvDocument, notice: Notice | null = null): void {
    clearTimer();
    const editLocale = document.locales.available.includes(get().editLocale)
      ? get().editLocale
      : document.locales.default;
    set({
      phase: 'ready',
      document,
      notice,
      loadError: null,
      saveStatus: 'saved',
      saveError: null,
      editLocale,
      selection: { kind: 'profile' },
    });
  }

  return {
    phase: 'loading',
    document: null,
    seedCandidate: null,
    loadError: null,
    notice: null,
    saveStatus: 'saved',
    saveError: null,
    lastSavedAt: null,
    editLocale: 'en',
    selection: { kind: 'profile' },
    focus: null,

    async init() {
      const result = await window.cvApi.loadProject();
      if (result.status === 'ready') {
        openDocument(
          result.document,
          result.migratedFrom !== null
            ? {
                kind: 'info',
                key: 'notice.migrated',
                params: { from: result.migratedFrom, file: result.backupFile ?? '' },
              }
            : null,
        );
        set({ editLocale: result.document.locales.default });
      } else if (result.status === 'empty') {
        set({ phase: 'welcome', seedCandidate: result.seedCandidate?.fileName ?? null });
      } else {
        set({
          phase: 'error',
          loadError: { reason: result.reason, message: result.message },
          seedCandidate: result.seedCandidate?.fileName ?? null,
        });
      }
    },

    apply(operation) {
      const doc = get().document;
      if (!doc) return;
      const next = operation(doc);
      if (next === doc) return;
      set({ document: next, saveStatus: 'pending' });
      schedule();
    },

    flush: saveNow,

    async importProject(source) {
      await saveNow();
      const result = await window.cvApi.importProject(source);
      if (result.status === 'imported') {
        openDocument(result.document, {
          kind: 'info',
          key: result.backupFile ? 'notice.importedWithBackup' : 'notice.imported',
          params: { file: result.backupFile ?? '' },
        });
        set({ editLocale: result.document.locales.default });
      } else if (result.status === 'error') {
        set({
          notice: { kind: 'error', key: `importError.${result.reason}`, params: { message: result.message } },
        });
      }
    },

    async createEmpty() {
      await saveNow();
      const { document, backupFile } = await window.cvApi.createEmptyProject();
      openDocument(
        document,
        backupFile ? { kind: 'info', key: 'notice.newWithBackup', params: { file: backupFile } } : null,
      );
      set({ editLocale: document.locales.default });
    },

    setEditLocale(locale) {
      set({ editLocale: locale });
    },

    select(selection) {
      set({ selection });
    },

    focusOn(target) {
      const selection: Selection =
        target.sectionId === undefined
          ? { kind: 'profile' }
          : { kind: 'section', sectionId: target.sectionId };
      set({ selection, focus: { ...target, nonce: Date.now() } });
    },

    dismissNotice() {
      set({ notice: null });
    },
  };
});

/** Stable DOM id for a field input, used by "go to" links in the translations panel. */
export function fieldDomId(parts: {
  sectionId?: string;
  itemId?: string;
  fieldId?: string;
  index?: number;
}): string {
  return [
    'f',
    parts.sectionId ?? 'profile',
    parts.itemId ?? '-',
    parts.fieldId ?? '-',
    parts.index ?? '-',
  ].join('__');
}
