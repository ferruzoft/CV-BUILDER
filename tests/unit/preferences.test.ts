import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PreferencesStore } from '../../src/main/preferences';

let dir: string;
let file: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'cvb-prefs-'));
  file = join(dir, 'preferences.json');
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('PreferencesStore', () => {
  it('starts with the defaults when there is no file', async () => {
    expect(await new PreferencesStore(file).load()).toEqual({
      language: null,
      appearance: 'system',
      tutorialDone: false,
      readinessMilestone: 0,
    });
  });

  it('falls back to the defaults on a corrupt file', async () => {
    writeFileSync(file, '{ not json');
    expect(await new PreferencesStore(file).load()).toEqual({
      language: null,
      appearance: 'system',
      tutorialDone: false,
      readinessMilestone: 0,
    });
  });

  it('keeps valid fields and drops invalid or unknown ones, field by field', async () => {
    writeFileSync(file, JSON.stringify({ language: 'pt', appearance: 'purple', extra: 1 }));
    expect(await new PreferencesStore(file).load()).toEqual({
      language: 'pt',
      appearance: 'system',
      tutorialDone: false,
      readinessMilestone: 0,
    });
  });

  it('persists an update and reads it back after a restart', async () => {
    const store = new PreferencesStore(file);
    await store.load();
    expect(await store.update({ appearance: 'dark' })).toEqual({
      language: null,
      appearance: 'dark',
      tutorialDone: false,
      readinessMilestone: 0,
    });
    await store.update({ language: 'en' });
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({
      language: 'en',
      appearance: 'dark',
      tutorialDone: false,
      readinessMilestone: 0,
    });
    expect(await new PreferencesStore(file).load()).toEqual({
      language: 'en',
      appearance: 'dark',
      tutorialDone: false,
      readinessMilestone: 0,
    });
  });

  it('keeps whether the tutorial was done, and ignores a non-boolean value', async () => {
    const store = new PreferencesStore(file);
    await store.load();
    await store.update({ tutorialDone: true });
    expect((await new PreferencesStore(file).load()).tutorialDone).toBe(true);
    writeFileSync(file, JSON.stringify({ tutorialDone: 'yes' }));
    expect((await new PreferencesStore(file).load()).tutorialDone).toBe(false);
  });

  it('keeps the highest readiness milestone celebrated: it never goes down, and odd values are ignored', async () => {
    const store = new PreferencesStore(file);
    await store.load();
    await store.update({ readinessMilestone: 80 });
    await store.update({ readinessMilestone: 50 });
    expect((await new PreferencesStore(file).load()).readinessMilestone).toBe(80);
    writeFileSync(file, JSON.stringify({ readinessMilestone: 75 }));
    expect((await new PreferencesStore(file).load()).readinessMilestone).toBe(0);
  });

  it('applies quick successive changes in order, so the file ends with the last one', async () => {
    const store = new PreferencesStore(file);
    await store.load();
    const sequence = ['dark', 'light', 'system', 'dark', 'light'] as const;
    await Promise.all([
      ...sequence.map((appearance) => store.update({ appearance })),
      store.update({ language: 'pt' }),
    ]);
    expect(store.get()).toEqual({
      language: 'pt',
      appearance: 'light',
      tutorialDone: false,
      readinessMilestone: 0,
    });
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(store.get());
  });

  it('changes nothing when the file cannot be written', async () => {
    writeFileSync(join(dir, 'not-a-folder'), 'x');
    const store = new PreferencesStore(join(dir, 'not-a-folder', 'preferences.json'));
    await store.load();
    await expect(store.update({ appearance: 'dark' })).rejects.toThrow();
    expect(store.get().appearance).toBe('system');
    // The queue keeps working after a failure.
    await expect(store.update({ appearance: 'light' })).rejects.toThrow();
  });
});
