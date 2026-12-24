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
import { MAX_EXPLAINED_BYTES, NO_PROBLEMS, sizeProblem, type ImportProblems } from '@core/import/problems';
import type { LeftOutList } from '@core/import/left-out';
import { readProject } from '@core/import/read-project';
import { createEmptyDocument } from '@core/project/empty';
import { CURRENT_SCHEMA_VERSION, MAX_DOCUMENT_BYTES, type CvDocument } from '@core/model/schema';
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
  | ImportFailure;

/** Why a file could not be read, with what to fix in it when that is known (ADR 0040). */
export type ImportFailure = {
  status: 'error';
  reason: 'tooLarge' | 'corrupt' | 'invalid' | 'newerVersion' | 'io';
  message: string;
} & ImportProblems;

export type ImportResult =
  | {
      status: 'imported';
      document: CvDocument;
      /** Source schemaVersion (0 for JSON Resume). */
      fromVersion: number;
      format: 'cvBuilder' | 'jsonResume';
      backupFile: string | null;
      /** What the file had that is not in the project (ADR 0042). */
      leftOut: LeftOutList;
    }
  | ImportFailure;

export function importFailure(
  reason: ImportFailure['reason'],
  message: string,
  problems: ImportProblems = NO_PROBLEMS,
): ImportFailure {
  const { problems: list, problemCount } = problems;
  return { status: 'error', reason, message, problems: list, problemCount };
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
      return importFailure('invalid', 'Unknown backup.');
    }
    return this.importPath(join(this.backupDir, name), 'before-restore');
  }

  async load(): Promise<LoadResult> {
    let raw: string;
    try {
      raw = await readFile(this.cvPath, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { status: 'empty' };
      return importFailure('io', describeError(error));
    }

    const read = readProject(raw, { jsonResume: false });
    if (!read.ok) return importFailure(read.reason, read.message, read);
    const { document, fromVersion } = read;
    if (fromVersion === CURRENT_SCHEMA_VERSION) {
      return { status: 'ready', document, migratedFrom: null, backupFile: null };
    }
    // Keep the pre-migration file, then persist the migrated document.
    const backupFile = await this.backupCurrent(`schema-v${fromVersion}`);
    await this.save(document);
    return { status: 'ready', document, migratedFrom: fromVersion, backupFile };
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
      const { size } = await stat(filePath);
      if (size > MAX_IMPORT_BYTES) {
        // Read only to say what weighs most in it, and not when it is out of all proportion.
        const content = size > MAX_EXPLAINED_BYTES ? null : await readFile(filePath, 'utf8');
        const message = `File larger than ${MAX_IMPORT_BYTES} bytes.`;
        return importFailure('tooLarge', message, sizeProblem(size, content));
      }
    } catch (error) {
      return importFailure('io', describeError(error));
    }
    return this.importPath(filePath, 'before-import');
  }

  private async importPath(filePath: string, backupReason: string): Promise<ImportResult> {
    let text: string;
    try {
      text = await readFile(filePath, 'utf8');
    } catch (error) {
      return importFailure('io', describeError(error));
    }
    return this.importText(text, backupReason);
  }

  /** Imports a file's text (CV Builder project, seed or JSON Resume) as the project, backing up the current one. */
  async importText(text: string, backupReason: string): Promise<ImportResult> {
    const read = readProject(text);
    if (!read.ok) return importFailure(read.reason, read.message, read);
    const { document, fromVersion, format, leftOut } = read;
    const backupFile = await this.backupCurrent(backupReason);
    await this.save(document);
    return { status: 'imported', document, fromVersion, format, backupFile, leftOut };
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
