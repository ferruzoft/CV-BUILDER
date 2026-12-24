import { create } from 'zustand';
import type { CvDocument } from '@core/model/schema';
import type { ImportFailure, LeftOut } from '../import/problem-text';
import { errorText } from './error-text';

export const AUTOSAVE_DELAY_MS = 600;
/** Edits closer together than this form one undo step (typing a word is one step, not one per key). */
export const UNDO_MERGE_MS = 1000;
export const UNDO_LIMIT = 100;

export interface ApplyOptions {
  /** Starts a new undo step even right after another edit (structure changes, deletions…). */
  checkpoint?: boolean;
}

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
  /** A file that could not be imported: the notice says why and lists what to fix (`key` is not used). */
  failure?: ImportFailure;
  /** What the imported file had that is not in the CV, listed under the notice (ADR 0042). */
  leftOut?: LeftOut;
}

interface ProjectState {
  phase: Phase;
  document: CvDocument | null;
  seedCandidate: string | null;
  loadError: ImportFailure | null;
  notice: Notice | null;
  saveStatus: SaveStatus;
  saveError: string | null;
  lastSavedAt: string | null;
  editLocale: string;
  selection: Selection;
  focus: FocusTarget | null;

  init: () => Promise<void>;
  /** Earlier documents (undo) and undone ones (redo), most recent last. */
  past: CvDocument[];
  future: CvDocument[];
  /** Applies a pure document operation, records it for undo and schedules an autosave. */
  apply: (operation: (doc: CvDocument) => CvDocument, options?: ApplyOptions) => void;
  undo: () => void;
  redo: () => void;
  /** Opens a document that main already saved (backup restored, zip imported). */
  openSaved: (document: CvDocument, notice: Notice | null) => void;
  flush: () => Promise<void>;
  importProject: (source: 'dialog' | 'seedCandidate') => Promise<void>;
  createEmpty: () => Promise<void>;
  setEditLocale: (locale: string) => void;
  select: (selection: Selection) => void;
  focusOn: (target: Omit<FocusTarget, 'nonce'>) => void;
  dismissNotice: () => void;
}

const NOTHING_TO_FIX = { problems: [], problemCount: 0 };

let timer: ReturnType<typeof setTimeout> | null = null;
let inFlight: Promise<void> | null = null;
let lastEditAt = 0;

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
        set({ saveStatus: 'error', saveError: errorText(error) });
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
    lastEditAt = 0;
    set({
      phase: 'ready',
      document,
      past: [],
      future: [],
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
    past: [],
    future: [],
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
      // A rejected call (a reply that cannot cross IPC, a crash in main) must not leave the app on "loading",
      // which looks like an empty project (SA-20261223-01, -09).
      const result = await window.cvApi.loadProject().catch((error: unknown) => {
        set({ phase: 'error', loadError: { ...NOTHING_TO_FIX, reason: 'io', message: errorText(error) } });
        return null;
      });
      if (result === null) return;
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
          loadError: result,
          seedCandidate: result.seedCandidate?.fileName ?? null,
        });
      }
    },

    apply(operation, options = {}) {
      const doc = get().document;
      if (!doc) return;
      const next = operation(doc);
      if (next === doc) return;
      const now = Date.now();
      const merge = !options.checkpoint && now - lastEditAt < UNDO_MERGE_MS && get().past.length > 0;
      lastEditAt = options.checkpoint ? 0 : now;
      set({
        document: next,
        past: merge ? get().past : [...get().past, doc].slice(-UNDO_LIMIT),
        future: [],
        saveStatus: 'pending',
      });
      schedule();
    },

    undo() {
      const { document, past, future } = get();
      const previous = past[past.length - 1];
      if (!document || !previous) return;
      lastEditAt = 0;
      set({
        document: previous,
        past: past.slice(0, -1),
        future: [...future, document],
        saveStatus: 'pending',
      });
      schedule();
    },

    redo() {
      const { document, past, future } = get();
      const next = future[future.length - 1];
      if (!document || !next) return;
      lastEditAt = 0;
      set({ document: next, past: [...past, document], future: future.slice(0, -1), saveStatus: 'pending' });
      schedule();
    },

    openSaved(document, notice) {
      openDocument(document, notice);
    },

    flush: saveNow,

    async importProject(source) {
      await saveNow();
      const result = await window.cvApi.importProject(source).catch((error: unknown) => {
        set({ notice: { kind: 'error', key: 'error.unexpected', params: { message: errorText(error) } } });
        return null;
      });
      if (result === null) return;
      if (result.status === 'imported') {
        openDocument(result.document, {
          kind: 'info',
          key: result.backupFile ? 'notice.importedWithBackup' : 'notice.imported',
          params: { file: result.backupFile ?? '' },
          leftOut: result.leftOut,
        });
        set({ editLocale: result.document.locales.default });
      } else if (result.status === 'error') {
        set({
          notice: { kind: 'error', key: `importError.${result.reason}`, failure: result },
        });
      }
    },

    async createEmpty() {
      await saveNow();
      const created = await window.cvApi.createEmptyProject().catch((error: unknown) => {
        set({ notice: { kind: 'error', key: 'error.unexpected', params: { message: errorText(error) } } });
        return null;
      });
      if (created === null) return;
      const { document, backupFile } = created;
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
