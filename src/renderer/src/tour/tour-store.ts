import { create } from 'zustand';
import { useNavigation } from '../store/navigation';
import { TOUR_STEPS } from './steps';

interface TourState {
  /** null until main's preferences are read. */
  tutorialDone: boolean | null;
  /** The "take the tour?" card is showing. */
  offer: boolean;
  /** Index into TOUR_STEPS while the tour runs. */
  step: number | null;
  load: () => Promise<void>;
  /** Called once a project is open: offers the tour the first time, at most once per session. */
  offerIfNeeded: () => void;
  /** "Not now" (asked again next time) or "Don't show again" (never offered again). */
  dismissOffer: (forGood: boolean) => void;
  start: () => void;
  next: () => void;
  back: () => void;
  /** Finished or skipped: either way the tour is not offered again; it can be repeated from the menus. */
  stop: () => void;
}

let offeredThisSession = false;

function markDone(): void {
  void window.cvApi.setPreferences({ tutorialDone: true }).catch(() => undefined);
}

export const useTour = create<TourState>()((set, get) => ({
  tutorialDone: null,
  offer: false,
  step: null,

  async load() {
    try {
      const prefs = await window.cvApi.getPreferences();
      set({ tutorialDone: prefs.tutorialDone });
    } catch {
      set({ tutorialDone: true }); // preferences unavailable: never get in the way
    }
  },

  offerIfNeeded() {
    if (offeredThisSession || get().tutorialDone !== false || get().step !== null) return;
    offeredThisSession = true;
    set({ offer: true });
  },

  dismissOffer(forGood) {
    set({ offer: false });
    if (forGood) {
      set({ tutorialDone: true });
      markDone();
    }
  },

  start() {
    offeredThisSession = true;
    // One step shows the editor's side panel: a folded one is unfolded for it.
    useNavigation.getState().setEditorAsideFolded(false);
    set({ offer: false, step: 0 });
  },

  next() {
    const step = get().step;
    if (step === null) return;
    if (step >= TOUR_STEPS.length - 1) get().stop();
    else set({ step: step + 1 });
  },

  back() {
    const step = get().step;
    if (step !== null && step > 0) set({ step: step - 1 });
  },

  stop() {
    set({ step: null, offer: false, tutorialDone: true });
    markDone();
  },
}));
