/**
 * What can still go wrong once the app has started on someone's computer (backlog item 19, ADR 0028): the data
 * folder cannot be written, the disk is nearly full, or the app's own files are missing. The operating system
 * or the installer already refuse an unsupported version; Electron brings its own Node.js, so nothing else
 * needs to be installed. Pure Node (no Electron) so it is unit-tested with temp folders.
 */
import { mkdir, readdir, rm, statfs, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { StartupProblemId } from '@shared/startup-messages';

export interface StartupProblem {
  id: StartupProblemId;
  /** The app cannot work: only "Quit" is offered. */
  fatal: boolean;
  /** Technical detail for the dialog (a path, an error code, the free space). */
  detail: string;
}

/** Below this, a warning: the CV, its backups and exports need little, but saving must not fail. */
export const MIN_FREE_BYTES = 100 * 1024 * 1024;

const errorText = (error: unknown) =>
  error instanceof Error ? ((error as NodeJS.ErrnoException).code ?? error.message) : String(error);

export async function checkStartup(options: {
  dataDir: string;
  /** Folders the app ships (themes, fonts, starter kit): each must exist and hold files. */
  resourceDirs: readonly string[];
  minFreeBytes?: number;
  /** For tests: the free bytes to assume instead of asking the disk. */
  freeBytes?: number;
}): Promise<StartupProblem[]> {
  const problems: StartupProblem[] = [];

  const probe = join(options.dataDir, `.write-check-${String(process.pid)}`);
  try {
    await mkdir(options.dataDir, { recursive: true });
    await writeFile(probe, 'ok');
    // Writing worked: that is the check. An antivirus or indexer may hold the new file a moment, so a failed
    // delete is not a problem (found in review: it stopped healthy computers).
    await rm(probe, { force: true }).catch(() => undefined);
  } catch (error) {
    problems.push({ id: 'dataFolder', fatal: true, detail: `${options.dataDir} (${errorText(error)})` });
  }

  const missing: string[] = [];
  for (const dir of options.resourceDirs) {
    const files = await readdir(dir).catch(() => [] as string[]);
    if (files.length === 0) missing.push(dir);
  }
  if (missing.length > 0) problems.push({ id: 'appFiles', fatal: true, detail: missing.join(', ') });

  // Only worth a warning while the app can save at all.
  if (!problems.some((p) => p.id === 'dataFolder')) {
    let free = options.freeBytes;
    if (free === undefined) {
      try {
        const s = await statfs(options.dataDir);
        free = s.bavail * s.bsize;
      } catch {
        free = undefined; // unknown: no warning rather than a false one
      }
    }
    const min = options.minFreeBytes ?? MIN_FREE_BYTES;
    if (free !== undefined && free < min) {
      problems.push({
        id: 'diskSpace',
        fatal: false,
        detail: `${String(Math.round(free / 1024 / 1024))} MB free`,
      });
    }
  }
  // Fatal problems first: they end the start.
  return problems.sort((a, b) => Number(b.fatal) - Number(a.fatal));
}
