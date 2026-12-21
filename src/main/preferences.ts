import { readFile } from 'node:fs/promises';
import {
  DEFAULT_PREFERENCES,
  isAppearance,
  isReadinessMilestone,
  isUiLanguage,
  type Appearance,
  type Preferences,
  type ReadinessMilestoneValue,
  type UiLanguage,
} from '@shared/preferences';
import { atomicWriteFile, toPrettyJson } from './storage/atomic-write';

/**
 * `<userData>/preferences.json`: interface language and appearance (ADR 0018). Lenient on read — a missing,
 * corrupt or partly invalid file falls back field by field to the defaults, never stops the app.
 */
export class PreferencesStore {
  private current: Preferences = { ...DEFAULT_PREFERENCES };
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly filePath: string) {}

  async load(): Promise<Preferences> {
    let raw: unknown;
    try {
      raw = JSON.parse((await readFile(this.filePath, 'utf8')).replace(/^\uFEFF/, ''));
    } catch {
      raw = null;
    }
    const value = (raw !== null && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    this.current = {
      language: isUiLanguage(value.language) ? value.language : DEFAULT_PREFERENCES.language,
      appearance: isAppearance(value.appearance) ? value.appearance : DEFAULT_PREFERENCES.appearance,
      tutorialDone:
        typeof value.tutorialDone === 'boolean' ? value.tutorialDone : DEFAULT_PREFERENCES.tutorialDone,
      readinessMilestone: isReadinessMilestone(value.readinessMilestone)
        ? value.readinessMilestone
        : DEFAULT_PREFERENCES.readinessMilestone,
    };
    return this.get();
  }

  get(): Preferences {
    return { ...this.current };
  }

  /**
   * Changes the given fields (`undefined` ones are left as they are). Updates run one after another, each
   * on top of the last SAVED state, and the new state is kept only once it is on disk: quick successive
   * changes cannot leave an older value in the file, and a failed write changes nothing.
   */
  update(patch: {
    language?: UiLanguage | undefined;
    appearance?: Appearance | undefined;
    tutorialDone?: boolean | undefined;
    readinessMilestone?: ReadinessMilestoneValue | undefined;
  }): Promise<Preferences> {
    const run = this.queue.then(async () => {
      const next: Preferences = {
        language: patch.language ?? this.current.language,
        appearance: patch.appearance ?? this.current.appearance,
        tutorialDone: patch.tutorialDone ?? this.current.tutorialDone,
        // A milestone is celebrated once: it never goes back down.
        readinessMilestone: Math.max(
          patch.readinessMilestone ?? 0,
          this.current.readinessMilestone,
        ) as ReadinessMilestoneValue,
      };
      await atomicWriteFile(this.filePath, toPrettyJson(next));
      this.current = next;
      return this.get();
    });
    this.queue = run.catch(() => undefined);
    return run;
  }
}
