import { create } from 'zustand';
import { milestoneToCelebrate, type Readiness } from '@core/readiness/score';
import type { ReadinessMilestoneValue } from '@shared/preferences';

/**
 * Milestones of the readiness score (50, 80, 100 %), each shown once — the first time it is reached — and
 * remembered in main's preferences (ADR 0029).
 */
interface MilestoneState {
  /** null until the preferences are read (nothing is celebrated before that). */
  celebrated: ReadinessMilestoneValue | null;
  /** The milestone to show now, until the user closes it. */
  showing: ReadinessMilestoneValue | null;
  load: () => Promise<void>;
  /**
   * Called with each new figure: shows and remembers a milestone reached for the first time. `fresh`: the length
   * was measured on the current document.
   */
  observe: (readiness: Readiness, fresh: boolean) => void;
  dismiss: () => void;
}

export const useMilestones = create<MilestoneState>()((set, get) => ({
  celebrated: null,
  showing: null,

  async load() {
    try {
      const prefs = await window.cvApi.getPreferences();
      set({ celebrated: prefs.readinessMilestone });
    } catch {
      set({ celebrated: 100 }); // preferences unavailable: celebrate nothing rather than every time
    }
  },

  observe(readiness, fresh) {
    const reached = milestoneToCelebrate(get().celebrated, readiness, fresh);
    if (reached === null) return;
    set({ celebrated: reached, showing: reached });
    void window.cvApi.setPreferences({ readinessMilestone: reached }).catch(() => undefined);
  },

  dismiss() {
    set({ showing: null });
  },
}));
