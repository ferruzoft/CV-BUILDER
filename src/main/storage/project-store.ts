/**
 * Local persistence of the CV project as human-readable JSON files:
 *
 *   <userData>/data/cv.json                ← the document (current schemaVersion)
 *   <userData>/data/backups/*.json         ← copies before any destructive change, daily automatic
 *                                            copies (the newest AUTO_BACKUPS_KEPT are kept) and manual ones
 *
 * Pure Node (no Electron imports) so it can be unit-tested with a temp folder.
 */
import { copyFile, mkdir, readdir, readFile, rename, rm, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { z } from 'zod';
import { fromJsonResume, jsonResumeSchema, looksLikeJsonResume } from '@core/export/json-resume';
import { migrateToCurrent } from '@core/migrations';
import { createEmptyDocument } from '@core/project/empty';
import { MAX_DOCUMENT_BYTES, type CvDocument } from '@core/model/schema';
import { parseDocument } from '@core/model/validate';
import { atomicWriteFile, fileTimestamp, toPrettyJson } from './atomic-write';
import { describeError } from '../error-text';

/** Largest project file imported: the same as a document over IPC (SA-20261223-11). */
export const MAX_IMPORT_BYTES = MAX_DOCUMENT_BYTES;
export const AUTO_BACKUP_EVERY_MS = 24 * 60 * 60 * 1000;
export const AUTO_BACKUPS_KEPT = 20;

/** `cv-<reason>-<timestamp>.json`, as written by `backupCurrent`. */
const BACKUP_NAME = /^cv-([a-z0-9-]+?)-(\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z)\.json$/;

export interface BackupInfo {
  name: string;
  /** Why it was made: auto, manual, before-import, before-restore, schema-v2… */
  reason: string;
  createdAt: string;
  size: number;
}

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
  return describeError(error);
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
  async backupCurrent(
    reason: string,
    mode: 'copy' | 'move' = 'copy',
    now: Date = new Date(),
  ): Promise<string | null> {
    if (!(await exists(this.cvPath))) return null;
    await mkdir(this.backupDir, { recursive: true });
    const name = `cv-${reason}-${fileTimestamp(now)}.json`;
    const target = join(this.backupDir, name);
    if (mode === 'move') await rename(this.cvPath, target);
    else await copyFile(this.cvPath, target);
    return name;
  }

  /** Backups, newest first (only files this app wrote: other files in the folder are ignored). */
  async listBackups(): Promise<BackupInfo[]> {
    let names: string[];
    try {
      names = await readdir(this.backupDir);
    } catch {
      return [];
    }
    const out: BackupInfo[] = [];
    for (const name of names) {
      const m = BACKUP_NAME.exec(name);
      if (!m?.[1] || !m[2]) continue;
      const info = await stat(join(this.backupDir, name));
      const iso = m[2].replace(/T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z$/, 'T$1:$2:$3.$4Z');
      out.push({ name, reason: m[1], createdAt: iso, size: info.size });
    }
    return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  /** A daily copy of the project; only the newest AUTO_BACKUPS_KEPT automatic copies are kept. */
  async autoBackup(now: Date = new Date()): Promise<string | null> {
    const autos = (await this.listBackups()).filter((b) => b.reason === 'auto');
    const newest = autos[0];
    let created: string | null = null;
    if (!newest || now.getTime() - Date.parse(newest.createdAt) >= AUTO_BACKUP_EVERY_MS) {
      created = await this.backupCurrent('auto', 'copy', now);
    }
    const all = (await this.listBackups()).filter((b) => b.reason === 'auto');
    for (const old of all.slice(AUTO_BACKUPS_KEPT)) await rm(join(this.backupDir, old.name), { force: true });
    return created;
  }

  /**
   * Restores a backup by NAME (never a path): the current project is backed up first, then the backup
   * is migrated and saved as the project.
   */
  async restoreBackup(name: string): Promise<ImportResult> {
    if (basename(name) !== name || !BACKUP_NAME.test(name)) {
      return { status: 'error', reason: 'invalid', message: 'Unknown backup.' };
    }
    const path = join(this.backupDir, name);
    let json: unknown;
    try {
      json = JSON.parse((await readFile(path, 'utf8')).replace(/^\uFEFF/, ''));
    } catch (error) {
      return { status: 'error', reason: 'corrupt', message: errorMessage(error) };
    }
    return this.importJson(json, 'before-restore');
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

    return this.importJson(json, 'before-import');
  }

  /** Imports parsed JSON (CV Builder project, seed or JSON Resume) as the project, backing up the current one. */
  async importJson(json: unknown, backupReason: string): Promise<ImportResult> {
    if (looksLikeJsonResume(json)) {
      const parsed = jsonResumeSchema.safeParse(json);
      if (!parsed.success) {
        return { status: 'error', reason: 'invalid', message: z.prettifyError(parsed.error) };
      }
      const { document } = fromJsonResume(parsed.data);
      const checked = parseDocument(document);
      if (!checked.ok) {
        const [issue] = checked.issues;
        const reason = issue?.code === 'tooLarge' ? 'tooLarge' : 'invalid';
        return { status: 'error', reason, message: issue?.message ?? 'Not a valid project.' };
      }
      const backupFile = await this.backupCurrent(backupReason);
      await this.save(document);
      return { status: 'imported', document, fromVersion: 0, format: 'jsonResume', backupFile };
    }

    const migrated = migrateToCurrent(json);
    if (!migrated.ok) {
      const { error, message } = migrated;
      const reason = error === 'newerVersion' || error === 'tooLarge' ? error : 'invalid';
      return { status: 'error', reason, message };
    }
    const backupFile = await this.backupCurrent(backupReason);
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
