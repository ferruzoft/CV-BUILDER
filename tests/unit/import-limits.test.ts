/**
 * Hostile imports found in the 2026-12-23 audit (docs/security/audit-2026-12-23.md). Every input is built here from
 * the fictitious fixture.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fromJsonResume, jsonResumeSchema } from '@core/export/json-resume';
import { idAllocator } from '@core/model/ids';
import { MAX_DOCUMENT_BYTES, MAX_SECTION_ITEMS } from '@core/model/schema';
import { ipcContract } from '@shared/ipc-contract';
import { IpcChannel } from '@shared/ipc-channels';
import { parseDocument } from '@core/model/validate';
import { MAX_IMPORT_BYTES, ProjectStore } from '../../src/main/storage/project-store';
import { importProjectZip, zipEntryCount, ZIP_MARKER } from '../../src/main/storage/project-zip';
import JSZip from 'jszip';
import { fixtureDocument } from './core/helpers';

let dir: string;
let store: ProjectStore;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'cv-limits-'));
  store = new ProjectStore(join(dir, 'data'));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

/** `[[[…]]]`, `depth` levels deep, as JSON text (building it as an object would need the same depth to stringify). */
const deepJson = (depth: number) => '['.repeat(depth) + ']'.repeat(depth);

/** The fixture document as JSON text with `marker` (a JSON literal) put where the test says. */
function documentWith(place: (doc: ReturnType<typeof fixtureDocument>) => void): string {
  const doc = fixtureDocument();
  place(doc);
  return JSON.stringify(doc);
}

describe('SA-20261223-01: nesting depth of free-form values', () => {
  const DEEP = '"__DEEP__"';

  it.each([
    [
      'an item value',
      (doc: ReturnType<typeof fixtureDocument>) => {
        doc.sections[0]!.items[0]!.values.x = '__DEEP__';
      },
    ],
    [
      'a field default',
      (doc: ReturnType<typeof fixtureDocument>) => {
        doc.sections[0]!.fields[0]!.defaultValue = '__DEEP__';
      },
    ],
  ])('refuses %s nested thousands of levels deep and keeps the current project', async (_where, place) => {
    const current = fixtureDocument();
    await store.save(current);
    const before = readFileSync(store.cvPath, 'utf8');

    const file = join(dir, 'deep.json');
    writeFileSync(file, documentWith(place).replace(DEEP, deepJson(3000)));
    const result = await store.importFile(file);

    expect(result).toMatchObject({ status: 'error', reason: 'invalid' });
    expect(readFileSync(store.cvPath, 'utf8')).toBe(before);
  });

  it('refuses such a document at the schema, whichever way it arrives (save, load, IPC)', () => {
    const json = JSON.parse(
      documentWith((doc) => {
        doc.sections[0]!.items[0]!.values.x = '__DEEP__';
      }).replace(DEEP, deepJson(100)),
    ) as unknown;
    expect(parseDocument(json).ok).toBe(false);
  });

  it('caps the items of a section', () => {
    const doc = fixtureDocument();
    const items = doc.sections[0]!.items;
    doc.sections[0]!.items = Array.from({ length: MAX_SECTION_ITEMS + 1 }, (_, i) => ({
      ...items[0]!,
      id: `i-${i}`,
    }));
    expect(parseDocument(doc).ok).toBe(false);
  });

  it('still accepts the nesting real values use', () => {
    expect(parseDocument(fixtureDocument()).ok).toBe(true);
    const doc = fixtureDocument();
    doc.sections[0]!.items[0]!.values.x = { a: [{ b: { c: ['d'] } }] };
    expect(parseDocument(doc).ok).toBe(true);
  });
});

describe('SA-20261223-02: JSON Resume import time', () => {
  it('imports thousands of items with the same name in linear time', () => {
    // Past the schema's cap on purpose: the id allocation itself must stay linear.
    const json = {
      basics: { name: 'Jane Example' },
      work: Array.from({ length: 20_000 }, () => ({ name: 'a', position: 'a' })),
    } as Parameters<typeof fromJsonResume>[0];
    const started = performance.now();
    const { document } = fromJsonResume(json);
    expect(performance.now() - started).toBeLessThan(1000);
    const ids = document.sections.flatMap((s) => s.items.map((i) => `${s.id}/${i.id}`));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('refuses a JSON Resume with more items in a section than a CV can use', () => {
    const result = jsonResumeSchema.safeParse({
      work: Array.from({ length: 20_000 }, () => ({ name: 'a' })),
    });
    expect(result.success).toBe(false);
  });

  it('idAllocator hands out base, base-2, base-3… without repeating, in linear time', () => {
    const next = idAllocator();
    expect([next('A'), next('a'), next('a-2'), next('a')]).toEqual(['a', 'a-2', 'a-2-2', 'a-3']);
    const many = idAllocator();
    const started = performance.now();
    for (let i = 0; i < 50_000; i++) many('same');
    expect(performance.now() - started).toBeLessThan(1000);
  });
});

describe('SA-20261223-15 and -19: project zip entries', () => {
  const marker = JSON.stringify({ format: 'cv-builder-project', version: 1 });

  it('refuses entry names the zip library had to clean (../../cv.json)', async () => {
    const zip = new JSZip();
    zip.file(ZIP_MARKER, marker);
    zip.file('../../cv.json', JSON.stringify(fixtureDocument()));
    const file = join(dir, 'dotdot.zip');
    writeFileSync(file, await zip.generateAsync({ type: 'uint8array' }));
    const result = await importProjectZip(store, join(dir, 'themes'), file);
    expect(result).toMatchObject({ status: 'error', reason: 'invalid' });
    expect(() => readFileSync(store.cvPath)).toThrow();
  });

  it('reads the entry count from the end of the archive, before unpacking its directory', async () => {
    const zip = new JSZip();
    for (let i = 0; i < 700; i++) zip.file(`e${String(i)}`, '');
    const bytes = await zip.generateAsync({ type: 'uint8array' });
    expect(zipEntryCount(bytes)).toBe(700);
    expect(zipEntryCount(new Uint8Array([1, 2, 3]))).toBeNull();
    // A Zip64 archive says 0xffff here: more than a project zip may hold either way (found in review).
    const zip64 = new Uint8Array(22);
    new DataView(zip64.buffer).setUint32(0, 0x06054b50, true);
    new DataView(zip64.buffer).setUint16(10, 0xffff, true);
    expect(zipEntryCount(zip64)).toBe(0xffff);
    const file = join(dir, 'many.zip');
    writeFileSync(file, bytes);
    expect(await importProjectZip(store, join(dir, 'themes'), file)).toMatchObject({
      status: 'error',
      reason: 'tooLarge',
    });
  });
});

describe('SA-20261223-11: documents over IPC', () => {
  it('the contracts that carry a document refuse one larger than an import may be', () => {
    const save = ipcContract[IpcChannel.ProjectSave].request;
    const doc = fixtureDocument();
    expect(save.safeParse({ document: doc }).success).toBe(true);
    doc.profile.name = 'x'.repeat(MAX_DOCUMENT_BYTES);
    expect(save.safeParse({ document: doc }).success).toBe(false);
  });

  it('every request that carries a document uses the bounded schema', () => {
    const big = fixtureDocument();
    big.profile.name = 'x'.repeat(MAX_DOCUMENT_BYTES);
    const carriers = Object.entries(ipcContract).filter(([, c]) => {
      const shape = (c.request as { shape?: Record<string, unknown> }).shape;
      return shape !== undefined && 'document' in shape;
    });
    expect(carriers.length).toBeGreaterThan(3);
    for (const [channel, contract] of carriers) {
      const shape = (
        contract.request as unknown as {
          shape: Record<string, { safeParse(v: unknown): { success: boolean } }>;
        }
      ).shape;
      expect(shape.document!.safeParse(big).success, channel).toBe(false);
    }
  });

  it('imports and the IPC limit are the same number', () => {
    expect(MAX_IMPORT_BYTES).toBe(MAX_DOCUMENT_BYTES);
  });
});
