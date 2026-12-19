import { CURRENT_SCHEMA_VERSION } from '@core/model/schema';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setProfileField } from '@core/model/operations';
import { atomicWriteFile, fileTimestamp, toPrettyJson } from '../../src/main/storage/atomic-write';
import { ProjectStore } from '../../src/main/storage/project-store';

const FIXTURE = resolve(__dirname, '../../fixtures/cv-fixture.json');

let dir: string;
let store: ProjectStore;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'cv-store-'));
  store = new ProjectStore(join(dir, 'data'));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const backups = () => {
  try {
    return readdirSync(store.backupDir);
  } catch {
    return [];
  }
};

describe('atomicWriteFile', () => {
  it('writes content and leaves no temporary files behind', async () => {
    const target = join(dir, 'nested', 'file.json');
    await atomicWriteFile(target, 'one');
    await atomicWriteFile(target, 'two');
    expect(readFileSync(target, 'utf8')).toBe('two');
    expect(readdirSync(join(dir, 'nested'))).toEqual(['file.json']);
  });

  it('produces LF-only pretty JSON and Windows-safe timestamps', () => {
    expect(toPrettyJson({ a: 1 })).toBe('{\n  "a": 1\n}\n');
    expect(fileTimestamp(new Date('2026-12-18T17:30:00.123Z'))).toBe('2026-12-18T17-30-00-123Z');
  });
});

describe('ProjectStore', () => {
  it('reports an empty project when there is no file', async () => {
    expect(await store.load()).toEqual({ status: 'empty' });
  });

  it('imports the v1 seed fixture, migrating it and persisting the current version', async () => {
    const result = await store.importFile(FIXTURE);
    expect(result).toMatchObject({ status: 'imported', fromVersion: 1, backupFile: null });
    const saved = JSON.parse(readFileSync(store.cvPath, 'utf8')) as { schemaVersion: number };
    expect(saved.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    const loaded = await store.load();
    expect(loaded).toMatchObject({ status: 'ready', migratedFrom: null });
  });

  it('migrates an old cv.json on load, keeping a backup of the original', async () => {
    await store.createEmpty(); // creates folders
    writeFileSync(store.cvPath, readFileSync(FIXTURE, 'utf8'));
    const loaded = await store.load();
    expect(loaded).toMatchObject({ status: 'ready', migratedFrom: 1 });
    expect(backups().some((f) => f.startsWith('cv-schema-v1-'))).toBe(true);
    expect((JSON.parse(readFileSync(store.cvPath, 'utf8')) as { schemaVersion: number }).schemaVersion).toBe(
      CURRENT_SCHEMA_VERSION,
    );
  });

  it('never overwrites a corrupt file on load', async () => {
    await store.createEmpty();
    writeFileSync(store.cvPath, '{ not json');
    expect(await store.load()).toMatchObject({ status: 'error', reason: 'corrupt' });
    expect(readFileSync(store.cvPath, 'utf8')).toBe('{ not json');
  });

  it('reports files from a newer app version without touching them', async () => {
    await store.createEmpty();
    writeFileSync(store.cvPath, '{"schemaVersion": 99}');
    expect(await store.load()).toMatchObject({ status: 'error', reason: 'newerVersion' });
  });

  it('save round-trips and refuses invalid documents', async () => {
    const { document } = await store.createEmpty();
    const edited = setProfileField(document, 'name', 'Ana Ejemplo');
    await store.save(edited);
    const loaded = await store.load();
    expect(loaded.status === 'ready' && loaded.document.profile.name).toBe('Ana Ejemplo');
    const broken = { ...edited, schemaVersion: 1 } as unknown as typeof edited;
    await expect(store.save(broken)).rejects.toThrow(/invalid document/);
  });

  it('backs up the current project before importing over it', async () => {
    await store.importFile(FIXTURE);
    const second = await store.importFile(FIXTURE);
    expect(second.status === 'imported' && second.backupFile).toMatch(/^cv-before-import-/);
  });

  it('createEmpty moves an unreadable project to backups instead of deleting it', async () => {
    await store.createEmpty();
    writeFileSync(store.cvPath, '{ broken');
    const { backupFile } = await store.createEmpty();
    expect(backupFile).toMatch(/^cv-before-new-/);
    expect(readFileSync(join(store.backupDir, backupFile ?? ''), 'utf8')).toBe('{ broken');
  });

  it('rejects invalid and non-JSON imports with a reason', async () => {
    const bad = join(dir, 'bad.json');
    writeFileSync(bad, '{"schemaVersion": 1}');
    expect(await store.importFile(bad)).toMatchObject({ status: 'error', reason: 'invalid' });
    writeFileSync(bad, 'nope');
    expect(await store.importFile(bad)).toMatchObject({ status: 'error', reason: 'corrupt' });
    expect(await store.importFile(join(dir, 'missing.json'))).toMatchObject({
      status: 'error',
      reason: 'io',
    });
  });

  it('accepts files with a UTF-8 BOM (common on Windows)', async () => {
    const withBom = join(dir, 'bom.json');
    writeFileSync(withBom, `\uFEFF${readFileSync(FIXTURE, 'utf8')}`);
    expect(await store.importFile(withBom)).toMatchObject({ status: 'imported' });
  });
});
