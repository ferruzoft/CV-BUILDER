/**
 * Schema migrations. Every persisted or imported JSON goes through `migrateToCurrent`:
 *
 *   v1 (seed format) ──migrateV1ToV2──▶ v2 (generic sections) ──migrateV2ToV3──▶ v3 (variants) ──▶ … ▶ CURRENT
 *
 * To add version N+1: bump CURRENT_SCHEMA_VERSION, add a step `N: (doc) => docN1`
 * to `STEPS`, and add tests in tests/unit/migrations.test.ts.
 */
import { z } from 'zod';
import { CURRENT_SCHEMA_VERSION, type CvDocument } from '../model/schema';
import { parseDocument, type ValidationIssue } from '../model/validate';
import { migrateV1ToV2, seedV1Schema } from './v1-seed';
import { migrateV2ToV3 } from './v2-variants';

export type MigrationResult =
  | { ok: true; document: CvDocument; fromVersion: number; migrated: boolean }
  | {
      ok: false;
      error: 'notAnObject' | 'unknownVersion' | 'newerVersion' | 'tooLarge' | 'invalid';
      message: string;
      issues?: ValidationIssue[];
    };

/** Step from version N to N+1. Input is validated by the step itself. */
type Step = (input: unknown) => { ok: true; value: unknown } | { ok: false; message: string };

const STEPS: Record<number, Step> = {
  1: (input) => {
    const parsed = seedV1Schema.safeParse(input);
    if (!parsed.success) return { ok: false, message: z.prettifyError(parsed.error) };
    return { ok: true, value: migrateV1ToV2(parsed.data) };
  },
  2: (input) => migrateV2ToV3(input),
};

export function migrateToCurrent(input: unknown): MigrationResult {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, error: 'notAnObject', message: 'The file does not contain a JSON object.' };
  }
  const version = (input as { schemaVersion?: unknown }).schemaVersion;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return { ok: false, error: 'unknownVersion', message: 'Missing or invalid "schemaVersion".' };
  }
  if (version > CURRENT_SCHEMA_VERSION) {
    return {
      ok: false,
      error: 'newerVersion',
      message: `The file uses schemaVersion ${version}, newer than this app supports (${CURRENT_SCHEMA_VERSION}).`,
    };
  }

  let current: unknown = input;
  for (let v = version; v < CURRENT_SCHEMA_VERSION; v++) {
    const step = STEPS[v];
    if (!step)
      return { ok: false, error: 'unknownVersion', message: `No migration from schemaVersion ${v}.` };
    const result = step(current);
    if (!result.ok) return { ok: false, error: 'invalid', message: result.message };
    current = result.value;
  }

  const parsed = parseDocument(current);
  if (!parsed.ok) {
    const tooLarge = parsed.issues.find((issue) => issue.code === 'tooLarge');
    if (tooLarge) return { ok: false, error: 'tooLarge', message: tooLarge.message };
    return {
      ok: false,
      error: 'invalid',
      message: 'The document does not match the schema.',
      issues: parsed.issues,
    };
  }
  return {
    ok: true,
    document: parsed.document,
    fromVersion: version,
    migrated: version !== CURRENT_SCHEMA_VERSION,
  };
}
