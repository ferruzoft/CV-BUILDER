/**
 * Local persistence of the CV project as human-readable JSON files:
 *
 *   <userData>/data/cv.json                ← the document (current schemaVersion)
 *   <userData>/data/backups/*.json         ← automatic copies before any destructive change
 *
 * Pure Node (no Electron imports) so it can be unit-tested with a temp folder.
 */
import { copyFile, mkdir, readFile, rename, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { fromJsonResume, jsonResumeSchema, looksLikeJsonResume } from '@core/export/json-resume';
import { migrateToCurrent } from '@core/migrations';
import { createEmptyDocument } from '@core/project/empty';
import type { CvDocument } from '@core/model/schema';
import { parseDocument } from '@core/model/validate';
import { atomicWriteFile, fileTimestamp, toPrettyJson } from './atomic-write';

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

export type LoadResult =
  | { status: 'ready'; document: CvDocument; migratedFrom: number | null; backupFile: string | null }
  | { status: 'empty' }
  | { status: 'error'; reason: 'corrupt' | 'invalid' | 'newerVersion' | 'io'; message: string };

export type ImportResult =
  | {
      status: 'imported';
      document: CvDocument;
      /** Source schemaVersion (0 for JSON Resume). */
      fromVersion: number;
      format: 'cvBuilder' | 'jsonResume';
      backupFile: string | null;
    }
  | { status: 'error'; reason: 'tooLarge' | 'corrupt' | 'invalid' | 'newerVersion' | 'io'; message: string };

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

export class ProjectStore {
  readonly cvPath: string;
  readonly backupDir: string;

  constructor(readonly dataDir: string) {
    this.cvPath = join(dataDir, 'cv.json');
    this.backupDir = join(dataDir, 'backups');
  }

  /** Copies (or moves) the current cv.json into backups/, returning the backup file name. */
  async backupCurrent(reason: string, mode: 'copy' | 'move' = 'copy'): Promise<string | null> {
    if (!(await exists(this.cvPath))) return null;
    await mkdir(this.backupDir, { recursive: true });
    const name = `cv-${reason}-${fileTimestamp()}.json`;
    const target = join(this.backupDir, name);
    if (mode === 'move') await rename(this.cvPath, target);
    else await copyFile(this.cvPath, target);
    return name;
  }

  async load(): Promise<LoadResult> {
    let raw: string;
    try {
      raw = await readFile(this.cvPath, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { status: 'empty' };
      return { status: 'error', reason: 'io', message: errorMessage(error) };
    }

    let json: unknown;
    try {
      json = JSON.parse(raw.replace(/^\uFEFF/, ''));
    } catch (error) {
      return { status: 'error', reason: 'corrupt', message: errorMessage(error) };
    }

    const migrated = migrateToCurrent(json);
    if (!migrated.ok) {
      return {
        status: 'error',
        reason: migrated.error === 'newerVersion' ? 'newerVersion' : 'invalid',
        message: migrated.message,
      };
    }
    if (!migrated.migrated) {
      return { status: 'ready', document: migrated.document, migratedFrom: null, backupFile: null };
    }
    // Keep the pre-migration file, then persist the migrated document.
    const backupFile = await this.backupCurrent(`schema-v${migrated.fromVersion}`);
    await this.save(migrated.document);
    return { status: 'ready', document: migrated.document, migratedFrom: migrated.fromVersion, backupFile };
  }

  /** Saves a document. Throws if it does not match the schema (the file is never left invalid). */
  async save(document: CvDocument): Promise<{ savedAt: string }> {
    const parsed = parseDocument(document);
    if (!parsed.ok) {
      throw new Error(
        `Refusing to save an invalid document: ${parsed.issues[0]?.message ?? 'unknown error'}`,
      );
    }
    await atomicWriteFile(this.cvPath, toPrettyJson(parsed.document));
    return { savedAt: new Date().toISOString() };
  }

  /** Imports a seed (v1) or a project file (v2), migrating it. The current project is backed up first. */
  async importFile(filePath: string): Promise<ImportResult> {
    try {
      const info = await stat(filePath);
      if (info.size > MAX_IMPORT_BYTES) {
        return {
          status: 'error',
          reason: 'tooLarge',
          message: `File larger than ${MAX_IMPORT_BYTES} bytes.`,
        };
      }
    } catch (error) {
      return { status: 'error', reason: 'io', message: errorMessage(error) };
    }

    let json: unknown;
    try {
      json = JSON.parse((await readFile(filePath, 'utf8')).replace(/^\uFEFF/, ''));
    } catch (error) {
      return { status: 'error', reason: 'corrupt', message: errorMessage(error) };
    }

    if (looksLikeJsonResume(json)) {
      const parsed = jsonResumeSchema.safeParse(json);
      if (!parsed.success) {
        return { status: 'error', reason: 'invalid', message: z.prettifyError(parsed.error) };
      }
      const { document } = fromJsonResume(parsed.data);
      const backupFile = await this.backupCurrent('before-import');
      await this.save(document);
      return { status: 'imported', document, fromVersion: 0, format: 'jsonResume', backupFile };
    }

    const migrated = migrateToCurrent(json);
    if (!migrated.ok) {
      return {
        status: 'error',
        reason: migrated.error === 'newerVersion' ? 'newerVersion' : 'invalid',
        message: migrated.message,
      };
    }
    const backupFile = await this.backupCurrent('before-import');
    await this.save(migrated.document);
    return {
      status: 'imported',
      document: migrated.document,
      fromVersion: migrated.fromVersion,
      format: 'cvBuilder',
      backupFile,
    };
  }

  /** Starts a blank project. An existing (possibly unreadable) cv.json is moved to backups/, never deleted. */
  async createEmpty(
    locales?: readonly string[],
  ): Promise<{ document: CvDocument; backupFile: string | null }> {
    const backupFile = await this.backupCurrent('before-new', 'move');
    const document = createEmptyDocument(locales);
    await this.save(document);
    return { document, backupFile };
  }
}
