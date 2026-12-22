import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The editor's side panel folds (backlog item 28, ADR 0031): remembered on this computer, and unfolded whenever
 * something needs it shown — the translations asked for by the readiness checklist, or the tour.
 */

const storage = new Map<string, string>();

beforeEach(() => {
  storage.clear();
  vi.resetModules();
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        storage.set(key, value);
      },
    },
  });
});

const navigation = async () => (await import('./navigation')).useNavigation;

describe('the editor side panel fold', () => {
  it('starts unfolded, and remembers a fold for the next start', async () => {
    let nav = await navigation();
    expect(nav.getState().editorAsideFolded).toBe(false);
    nav.getState().setEditorAsideFolded(true);
    expect(storage.get('cv-builder.editorAsideFolded')).toBe('true');

    vi.resetModules();
    nav = await navigation();
    expect(nav.getState().editorAsideFolded).toBe(true);
  });

  it('unfolds when a tab of the panel is asked for (the readiness fix for translations)', async () => {
    const nav = await navigation();
    nav.getState().setEditorAsideFolded(true);
    nav.getState().setEditorAside('translations');
    expect(nav.getState()).toMatchObject({ editorAside: 'translations', editorAsideFolded: false });
    expect(storage.get('cv-builder.editorAsideFolded')).toBe('false');
  });

  it('unfolds when the tour starts (one of its steps shows the panel)', async () => {
    const nav = await navigation();
    nav.getState().setEditorAsideFolded(true);
    const { useTour } = await import('../tour/tour-store');
    useTour.getState().start();
    expect(nav.getState().editorAsideFolded).toBe(false);
  });

  it('still folds when the computer refuses to store it', async () => {
    vi.stubGlobal('window', {
      localStorage: {
        getItem: () => {
          throw new Error('denied');
        },
        setItem: () => {
          throw new Error('denied');
        },
      },
    });
    const nav = await navigation();
    expect(nav.getState().editorAsideFolded).toBe(false);
    nav.getState().setEditorAsideFolded(true);
    expect(nav.getState().editorAsideFolded).toBe(true);
  });
});
