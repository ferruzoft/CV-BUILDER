import { stat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { app, BrowserWindow, dialog, shell } from 'electron';
import { IpcChannel } from '@shared/ipc-channels';
import type { createIpcRegistrar } from './ipc';
import { ProjectStore } from './storage/project-store';

const SEED_FILE_NAME = 'cv-seed.json';

async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

/**
 * Where a seed can be found automatically (first launch). Paths stay in main;
 * the renderer only learns the file name.
 *  1. CV_BUILDER_SEED environment variable (also used by E2E tests with the fixture);
 *  2. <userData>/cv-seed.json (drop the file there in a packaged install);
 *  3. development only: <project root>/cv-seed.json.
 * CV_BUILDER_SEED_AUTODETECT=0 disables 2 and 3: E2E tests set it so they can never pick up
 * the developer's REAL seed from the project folder (see ADR 0004).
 */
export async function findSeedCandidate(): Promise<string | null> {
  const candidates: string[] = [];
  const fromEnv = process.env.CV_BUILDER_SEED;
  if (fromEnv !== undefined && fromEnv !== '') candidates.push(fromEnv);
  if (process.env.CV_BUILDER_SEED_AUTODETECT !== '0') {
    candidates.push(join(app.getPath('userData'), SEED_FILE_NAME));
    if (!app.isPackaged) candidates.push(join(app.getAppPath(), SEED_FILE_NAME));
  }
  for (const candidate of candidates) {
    if (await isFile(candidate)) return candidate;
  }
  return null;
}

export function registerProjectHandlers(handle: ReturnType<typeof createIpcRegistrar>): ProjectStore {
  const store = new ProjectStore(join(app.getPath('userData'), 'data'));

  handle(IpcChannel.ProjectLoad, async () => {
    const result = await store.load();
    if (result.status === 'ready') return result;
    const candidate = await findSeedCandidate();
    const seedCandidate = candidate === null ? null : { fileName: basename(candidate) };
    return result.status === 'empty' ? { status: 'empty', seedCandidate } : { ...result, seedCandidate };
  });

  handle(IpcChannel.ProjectSave, ({ document }) => store.save(document));

  handle(IpcChannel.ProjectImport, async ({ source }, event) => {
    let filePath: string | null;
    if (source === 'seedCandidate') {
      filePath = await findSeedCandidate();
      if (filePath === null) {
        return { status: 'error', reason: 'noCandidate', message: 'No seed file found.' } as const;
      }
    } else {
      const parent = BrowserWindow.fromWebContents(event.sender);
      const options: Electron.OpenDialogOptions = {
        properties: ['openFile'],
        filters: [{ name: 'JSON', extensions: ['json'] }],
      };
      const picked = parent
        ? await dialog.showOpenDialog(parent, options)
        : await dialog.showOpenDialog(options);
      if (picked.canceled || picked.filePaths.length === 0) return { status: 'cancelled' } as const;
      filePath = picked.filePaths[0] ?? null;
    }
    if (filePath === null) return { status: 'cancelled' } as const;
    return store.importFile(filePath);
  });

  handle(IpcChannel.ProjectCreateEmpty, ({ locales }) => store.createEmpty(locales));

  handle(IpcChannel.ProjectRevealDataFolder, async () => {
    const error = await shell.openPath(store.dataDir);
    return { ok: error === '' };
  });

  return store;
}
