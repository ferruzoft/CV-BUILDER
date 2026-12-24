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
import {
  MAX_DOCUMENT_BYTES,
  MAX_DOCUMENT_ITEMS,
  MAX_DOCUMENT_VALUES,
  MAX_SECTION_FIELDS,
  MAX_SECTION_ITEMS,
  MAX_SECTIONS,
  MAX_TEXT_OVERRIDES,
} from '@core/model/schema';
import { renderFilename } from '@core/export/filename';
import { toJsonResume } from '@core/export/json-resume';
import { variantMetadata } from '@core/metadata/propose';
import { resolveCv } from '@core/resolver/resolve';
import { defaultVariant } from '@core/variants/schema';
import { ipcContract } from '@shared/ipc-contract';
import { IpcChannel } from '@shared/ipc-channels';
import { parseDocument } from '@core/model/validate';
import { MAX_IMPORT_BYTES, ProjectStore } from '../../src/main/storage/project-store';
import { importProjectZip, ZIP_MARKER } from '../../src/main/storage/project-zip';
import { zipEntryCount } from '../../src/main/storage/zip-entries';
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

describe('SA-20261223-25: work that grows with items × fields × overrides', () => {
  /** A section of `items` empty items with `fields` text fields, and a variant with `overrides` text overrides. */
  function wideCv(items: number, fields: number, overrides: number) {
    const doc = fixtureDocument();
    const field = doc.sections[0]!.fields[0]!;
    doc.sections[0]!.fields = Array.from({ length: fields }, (_, i) => ({
      id: `f${i}`,
      label: field.label,
      type: 'text' as const,
      translatable: true,
      required: false,
      visible: true,
    }));
    doc.sections[0]!.items = Array.from({ length: items }, (_, i) => ({
      id: `i${i}`,
      visible: true,
      values: {},
    }));
    doc.variants = [
      {
        ...defaultVariant('en'),
        textOverrides: Array.from({ length: overrides }, () => ({
          sectionId: 's',
          itemId: 'i',
          fieldId: 'f',
          value: { en: 'x' },
        })),
      },
    ];
    return doc;
  }

  it('resolves in linear time, whatever the number of overrides', () => {
    // Past the limits below on purpose: the resolver itself must not multiply the three.
    const doc = wideCv(1000, 100, 10_000);
    const started = performance.now();
    resolveCv(doc, doc.variants[0]!);
    expect(performance.now() - started).toBeLessThan(1000);
  });

  it('refuses a document with more of anything than a CV can use', () => {
    const ok = (doc: ReturnType<typeof fixtureDocument>) => parseDocument(doc).ok;
    expect(ok(wideCv(10, 10, 10))).toBe(true);
    expect(ok(wideCv(1, MAX_SECTION_FIELDS + 1, 0))).toBe(false);
    expect(ok(wideCv(1, 1, MAX_TEXT_OVERRIDES + 1))).toBe(false);
    const doc = fixtureDocument();
    const section = doc.sections[0]!;
    doc.sections = Array.from({ length: MAX_SECTIONS + 1 }, (_, i) => ({ ...section, id: `s${i}` }));
    expect(ok(doc)).toBe(false);
    const links = fixtureDocument();
    links.profile.links = Array.from({ length: 1001 }, (_, i) => ({ id: `l${i}`, label: '', url: '' }));
    expect(ok(links)).toBe(false);
  });

  it('caps the items of all the sections together: 50,000 rows never opened again', () => {
    const doc = (sections: number, items: number) => {
      const wide = wideCv(items, 1, 0);
      wide.sections = Array.from({ length: sections }, (_, i) => ({ ...wide.sections[0]!, id: `s${i}` }));
      return parseDocument(wide).ok;
    };
    expect(doc(MAX_DOCUMENT_ITEMS / MAX_SECTION_ITEMS, MAX_SECTION_ITEMS)).toBe(true);
    expect(doc(MAX_DOCUMENT_ITEMS / MAX_SECTION_ITEMS + 1, MAX_SECTION_ITEMS)).toBe(false);
  });

  it('caps the values: items × fields, and every entry written inside a value or a default', () => {
    const cells = (items: number) => wideCv(items, MAX_SECTION_FIELDS, 0);
    expect(parseDocument(cells(400)).ok).toBe(true);
    const two = cells(300);
    two.sections = [two.sections[0]!, { ...two.sections[0]!, id: 's2' }];
    expect(parseDocument(two).ok).toBe(false);

    // Far under 5 MB, and fifty thousand bullets to draw.
    const bullets = Array.from({ length: MAX_DOCUMENT_VALUES }, () => '');
    const list = wideCv(1, 1, 0);
    list.sections[0]!.items[0]!.values.f0 = { en: bullets };
    expect(parseDocument(list).ok).toBe(false);
    const preset = wideCv(1, 1, 0);
    preset.sections[0]!.fields[0]!.defaultValue = { en: bullets };
    expect(parseDocument(preset).ok).toBe(false);
  });
});

describe('SA-20261223-25: small files that multiply (found in review)', () => {
  const languages = (n: number) =>
    Object.fromEntries(
      Array.from({ length: n }, (_, i) => [`aa-${i.toString(36).padStart(4, '0')}`, '']),
    ) as Record<string, string>;

  it.each([
    [
      'a field label',
      (doc: ReturnType<typeof fixtureDocument>, text: Record<string, string>) => {
        doc.sections[0]!.fields[0]!.label = text;
      },
    ],
    [
      'a rating level',
      (doc: ReturnType<typeof fixtureDocument>, text: Record<string, string>) => {
        doc.ratingLevels[0]!.label = text;
      },
    ],
    [
      'the headline',
      (doc: ReturnType<typeof fixtureDocument>, text: Record<string, string>) => {
        doc.profile.headline = text;
      },
    ],
  ])('refuses %s in more languages than a CV can have', (_where, put) => {
    const doc = fixtureDocument();
    put(doc, languages(100));
    expect(parseDocument(doc).ok).toBe(true);
    put(doc, languages(101));
    expect(parseDocument(doc).ok).toBe(false);
  });

  it('refuses a label too long to repeat beside every value', () => {
    const doc = fixtureDocument();
    doc.sections[0]!.fields[0]!.label = { en: 'x'.repeat(500) };
    expect(parseDocument(doc).ok).toBe(true);
    doc.sections[0]!.fields[0]!.label = { en: 'x'.repeat(501) };
    expect(parseDocument(doc).ok).toBe(false);
  });

  it('draws a section once, however many times the order names it', () => {
    const doc = fixtureDocument();
    const variant = doc.variants[0]!;
    const once = resolveCv(doc, { ...variant, sectionOrder: ['skills'] }).sections.map((s) => s.id);
    const many = resolveCv(doc, { ...variant, sectionOrder: Array.from({ length: 1000 }, () => 'skills') });
    expect(once[0]).toBe('skills');
    expect(many.sections.map((s) => s.id)).toEqual(once);
  });

  it('keeps file properties short, whatever their placeholders add up to', () => {
    const doc = fixtureDocument();
    const { locale } = doc.variants[0]!;
    doc.profile.name = 'x'.repeat(1_000_000);
    doc.metadata.title = { [locale]: '{nombre}'.repeat(100_000) };
    doc.metadata.keywords = { [locale]: Array.from({ length: 1000 }, () => '{nombre}') };
    const { title, keywords } = variantMetadata(doc, doc.variants[0]!, locale);
    expect(title.length).toBeLessThanOrEqual(10_000);
    expect(keywords.join('').length).toBeLessThan(1_000_000);
  });

  it.each(['-', '.', '/', ' '])('names files and links in linear time with a long run of "%s"', (char) => {
    const run = `a${char.repeat(300_000)}b`;
    const started = performance.now();
    renderFilename('CV_{nombre}', { name: run, variant: 'v', locale: 'en', theme: 't', ext: 'pdf' });
    const doc = fixtureDocument();
    doc.profile.links = [{ id: 'l', label: 'x', url: `https://example.com/${run}` }];
    toJsonResume(resolveCv(doc, doc.variants[0]!));
    expect(performance.now() - started).toBeLessThan(1000);
  });
});

describe('SA-20261223-26: a file under the limit whose project is over it', () => {
  const FEW = '["__MANY__"]';

  it('refuses it before anything is written, and keeps the current project', async () => {
    await store.save(fixtureDocument());
    const before = readFileSync(store.cvPath, 'utf8');
    const file = join(dir, 'grows.json');
    // 1e20 takes 4 characters in the file and 21 once written again.
    const many = `[${Array.from({ length: 40_000 }, () => '1e20').join(',')}]`;
    writeFileSync(
      file,
      documentWith((doc) => {
        doc.sections[0]!.items[0]!.values.x = ['__MANY__'];
        doc.profile.name = 'x'.repeat(MAX_IMPORT_BYTES - 400_000);
      }).replace(FEW, many),
    );
    expect(readFileSync(file).length).toBeLessThan(MAX_IMPORT_BYTES);

    const result = await store.importFile(file);

    expect(result).toMatchObject({ status: 'error', reason: 'tooLarge' });
    expect(readFileSync(store.cvPath, 'utf8')).toBe(before);
    expect(await store.listBackups()).toEqual([]);
  });

  it('the same for a JSON Resume that grows when it becomes a project', async () => {
    const file = join(dir, 'resume.json');
    const summary = 'x'.repeat(MAX_IMPORT_BYTES - 300);
    writeFileSync(file, JSON.stringify({ basics: { name: 'Jane Example', summary } }));
    const result = await store.importFile(file);
    expect(result).toMatchObject({ status: 'error', reason: 'tooLarge' });
    expect(await store.load()).toEqual({ status: 'empty' });
  });

  it('measures the project as it is written, so its own file can be imported again (found in review)', async () => {
    // Few characters each, but one line of the file per bullet.
    const doc = fixtureDocument();
    doc.sections[0]!.items[0]!.values.x = { en: Array.from({ length: 40_000 }, () => '') };
    doc.profile.name = 'x'.repeat(MAX_DOCUMENT_BYTES - 300_000);
    expect(JSON.stringify(doc).length).toBeLessThan(MAX_DOCUMENT_BYTES);
    expect(parseDocument(doc).ok).toBe(false);
    doc.profile.name = 'x'.repeat(MAX_DOCUMENT_BYTES - 1_500_000);
    await store.save(doc);
    expect(await store.importFile(store.cvPath)).toMatchObject({ status: 'imported' });
  });

  it('never saves what could not be loaded again', async () => {
    const doc = fixtureDocument();
    doc.profile.name = 'x'.repeat(MAX_DOCUMENT_BYTES);
    await expect(store.save(doc)).rejects.toThrow(/larger than/);
  });
});

describe('SA-20261223-32: every request is bounded', () => {
  const variant = { ...defaultVariant('en'), targetRole: { en: 'x'.repeat(MAX_DOCUMENT_BYTES) } };
  const document = fixtureDocument();

  it.each([
    [IpcChannel.PreviewRender, { document, variant }],
    [IpcChannel.ExportRun, { document, variant, format: 'pdf', fileName: 'a.pdf' }],
    [IpcChannel.ExportBatch, { document, jobs: [{ variant, format: 'pdf', fileName: 'a.pdf' }] }],
    [IpcChannel.ThemesDelete, { themeId: 'x'.repeat(200) }],
    [IpcChannel.ThemesExport, { themeId: 'x'.repeat(200) }],
    [IpcChannel.ThemesSave, { themeId: 'x'.repeat(200), patch: {}, mode: 'update' }],
  ] as const)('%s refuses an oversized variant or id', (channel, payload) => {
    expect(ipcContract[channel].request.safeParse(payload).success).toBe(false);
  });
});
