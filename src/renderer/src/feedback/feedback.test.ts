import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CvDocument } from '@core/model/schema';

/** Confirm before acting, report when done (ADR 0036): the store behind the dialog and the notices. */

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  // Autosave would call main; here it only has to exist.
  vi.stubGlobal('window', {
    cvApi: { saveProject: vi.fn(() => Promise.resolve({ savedAt: '2026-12-23T00:00:00.000Z' })) },
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const feedback = async () => (await import('./feedback-store')).useFeedback;

describe('the confirmation', () => {
  it('resolves with the answer, and a second request answers the first with no', async () => {
    const store = await feedback();
    const first = store.getState().confirm({ title: 'Delete A?', confirmLabel: 'Delete' });
    const second = store.getState().confirm({ title: 'Delete B?', confirmLabel: 'Delete' });
    await expect(first).resolves.toBe(false);
    expect(store.getState().confirming?.title).toBe('Delete B?');
    store.getState().answer(true);
    await expect(second).resolves.toBe(true);
    expect(store.getState().confirming).toBeNull();
  });
});

describe('the notice', () => {
  it('a success closes by itself; an error stays until closed', async () => {
    const { useFeedback, NOTICE_MS } = await import('./feedback-store');
    useFeedback.getState().notify({ kind: 'success', text: 'Saved.' });
    vi.advanceTimersByTime(NOTICE_MS - 1);
    expect(useFeedback.getState().notice?.text).toBe('Saved.');
    vi.advanceTimersByTime(1);
    expect(useFeedback.getState().notice).toBeNull();

    useFeedback.getState().notify({ kind: 'error', text: 'Not written.' });
    vi.advanceTimersByTime(NOTICE_MS * 10);
    expect(useFeedback.getState().notice?.text).toBe('Not written.');
    useFeedback.getState().dismiss();
    expect(useFeedback.getState().notice).toBeNull();
  });

  it('stays while the person is on it, and gets its full time again when they leave', async () => {
    const { useFeedback, NOTICE_MS } = await import('./feedback-store');
    useFeedback.getState().notify({ kind: 'success', text: 'Deleted.' });
    vi.advanceTimersByTime(NOTICE_MS - 100);
    useFeedback.getState().hold();
    vi.advanceTimersByTime(NOTICE_MS * 5);
    expect(useFeedback.getState().notice?.text).toBe('Deleted.');
    useFeedback.getState().release();
    vi.advanceTimersByTime(NOTICE_MS - 1);
    expect(useFeedback.getState().notice).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(useFeedback.getState().notice).toBeNull();
  });

  it('a success nobody asked for stays until closed, also after the pointer was on it', async () => {
    const { useFeedback, NOTICE_MS } = await import('./feedback-store');
    useFeedback.getState().notify({ kind: 'success', text: 'Updated.', stays: true });
    useFeedback.getState().hold();
    useFeedback.getState().release();
    vi.advanceTimersByTime(NOTICE_MS * 5);
    expect(useFeedback.getState().notice?.text).toBe('Updated.');
  });

  it('a newer notice replaces the older, and the older timer does not close it', async () => {
    const { useFeedback, NOTICE_MS } = await import('./feedback-store');
    useFeedback.getState().notify({ kind: 'success', text: 'First.' });
    vi.advanceTimersByTime(NOTICE_MS - 10);
    useFeedback.getState().notify({ kind: 'success', text: 'Second.' });
    vi.advanceTimersByTime(20);
    expect(useFeedback.getState().notice?.text).toBe('Second.');
  });
});

describe('Undo in a notice', () => {
  /** A document stand-in: the store only compares and keeps references. */
  const doc = (name: string) =>
    ({ profile: { name }, locales: { available: ['en'], default: 'en' } }) as unknown as CvDocument;

  it('undoes the change it reports, and does nothing after another edit', async () => {
    const { useProjectStore } = await import('../store/project-store');
    const { notifyUndoable } = await import('./undo-notice');
    const { useFeedback } = await import('./feedback-store');
    const store = useProjectStore.getState();
    store.openSaved(doc('before'), null);

    useProjectStore.getState().apply(() => doc('deleted'), { checkpoint: true });
    notifyUndoable('Deleted.', 'Undo');
    useFeedback.getState().notice?.actions[0]?.run();
    expect(useProjectStore.getState().document?.profile.name).toBe('before');

    useProjectStore.getState().apply(() => doc('deleted again'), { checkpoint: true });
    notifyUndoable('Deleted.', 'Undo');
    useProjectStore.getState().apply(() => doc('another edit'), { checkpoint: true });
    useFeedback.getState().notice?.actions[0]?.run();
    expect(useProjectStore.getState().document?.profile.name).toBe('another edit');
  });
});
