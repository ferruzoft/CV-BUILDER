/**
 * Ask before acting, report when done (ADR 0036). One confirmation dialog and one notice area for the whole window,
 * so every action that deletes, replaces or writes files asks the same way and reports the same way.
 */
import { create } from 'zustand';

export interface ConfirmRequest {
  /** The question, as a short heading ("Delete the font Arimo?"). */
  title: string;
  /** What will happen, and what will not ("The file is moved to the recycle bin."). */
  body?: string;
  /** The button that acts: a verb ("Delete", "Export"). */
  confirmLabel: string;
  /** `danger` for what deletes or replaces; `default` for what writes a new file. */
  tone?: 'danger' | 'default';
}

export interface NoticeAction {
  label: string;
  testId: string;
  run: () => void;
}

export interface Notice {
  /** Increases with every notice, so a new one replaces the old even with the same text. */
  id: number;
  kind: 'success' | 'error';
  text: string;
  actions: NoticeAction[];
  /** A success the person did not ask for (the app was updated): it stays until closed, like an error. */
  stays?: boolean;
}

/** How long a success notice stays (an error stays until closed). Long enough to reach its Undo. */
export const NOTICE_MS = 10_000;

interface FeedbackState {
  confirming: (ConfirmRequest & { resolve: (ok: boolean) => void }) | null;
  notice: Notice | null;
  /** Shows the dialog; resolves true when the person confirms, false when they cancel or press Escape. */
  confirm: (request: ConfirmRequest) => Promise<boolean>;
  /** Called by the dialog. */
  answer: (ok: boolean) => void;
  notify: (notice: Omit<Notice, 'id' | 'actions'> & { actions?: NoticeAction[] }) => void;
  dismiss: () => void;
  /** The person is on the notice (pointer or focus): it stays until they leave. */
  hold: () => void;
  /** They left: a success notice gets its full time again. */
  release: () => void;
}

let nextId = 1;
let timer: ReturnType<typeof setTimeout> | null = null;

export const useFeedback = create<FeedbackState>()((set, get) => ({
  confirming: null,
  notice: null,

  confirm(request) {
    // A second request while one is open answers the first with "no": never two dialogs at once.
    get().confirming?.resolve(false);
    return new Promise<boolean>((resolve) => {
      set({ confirming: { ...request, resolve } });
    });
  },

  answer(ok) {
    const pending = get().confirming;
    set({ confirming: null });
    pending?.resolve(ok);
  },

  notify({ actions = [], ...notice }) {
    const id = nextId++;
    set({ notice: { ...notice, id, actions } });
    startTimer(get().notice, () => {
      if (get().notice?.id === id) set({ notice: null });
    });
  },

  dismiss() {
    stopTimer();
    set({ notice: null });
  },

  hold() {
    stopTimer();
  },

  release() {
    const notice = get().notice;
    startTimer(notice, () => {
      if (get().notice?.id === notice?.id) set({ notice: null });
    });
  },
}));

function stopTimer(): void {
  if (timer !== null) clearTimeout(timer);
  timer = null;
}

/** Success notices close by themselves, unless they ask to stay; errors stay until closed. */
function startTimer(notice: Notice | null, close: () => void): void {
  stopTimer();
  if (notice?.kind === 'success' && notice.stays !== true) timer = setTimeout(close, NOTICE_MS);
}

/** Shorthands for components and stores. */
export const confirmAction = (request: ConfirmRequest): Promise<boolean> =>
  useFeedback.getState().confirm(request);
export const notifySuccess = (text: string, actions: NoticeAction[] = []): void => {
  useFeedback.getState().notify({ kind: 'success', text, actions });
};
