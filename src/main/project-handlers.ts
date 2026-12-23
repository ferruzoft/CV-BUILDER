import { stat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { app, BrowserWindow, dialog, shell } from 'electron';
import { IpcChannel } from '@shared/ipc-channels';
import { pickFile } from './file-dialogs';
import type { createIpcRegistrar } from './ipc';
import { starterKitDir, userFontsDir, userIconsDir, userThemesDir } from './resources';
import { atomicWriteFile } from './storage/atomic-write';
import { buildStarterKit } from './storage/starter-kit';
import { ProjectStore } from './storage/project-store';
import { exportProjectZip, importProjectZip } from './storage/project-zip';
import { testHook } from './test-hooks';

async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

/**
 * A file offered for import on the welcome screen, given by the CV_BUILDER_E2E_IMPORT environment variable
 * (E2E tests and automation use the fictitious fixture). The app never looks for a file on its own: a user
 * imports with the open dialog (ADR 0016). The path stays in main; the renderer only learns the file name.
 */
export async function findSeedCandidate(): Promise<string | null> {
  const fromEnv = testHook('CV_BUILDER_E2E_IMPORT');
  if (fromEnv === undefined || fromEnv === '') return null;
  return (await isFile(fromEnv)) ? fromEnv : null;
}

export function registerProjectHandlers(handle: ReturnType<typeof createIpcRegistrar>): ProjectStore {
  const store = new ProjectStore(join(app.getPath('userData'), 'data'));

  handle(IpcChannel.ProjectLoad, async () => {
    const result = await store.load();
    if (result.status === 'ready') {
      await store.autoBackup().catch(() => null);
      return result;
    }
    const candidate = await findSeedCandidate();
    const seedCandidate = candidate === null ? null : { fileName: basename(candidate) };
    return result.status === 'empty' ? { status: 'empty', seedCandidate } : { ...result, seedCandidate };
  });

  // Autosave runs every few hundred ms while typing: look for a due daily copy at most once an hour.
  let lastAutoBackupCheck = 0;
  handle(IpcChannel.ProjectSave, async ({ document }) => {
    const saved = await store.save(document);
    if (Date.now() - lastAutoBackupCheck > 60 * 60 * 1000) {
      lastAutoBackupCheck = Date.now();
      // A daily copy, taken after a successful save (never blocks saving if it fails).
      await store.autoBackup().catch(() => null);
    }
    return saved;
  });

  handle(IpcChannel.BackupsList, () => store.listBackups());
  handle(IpcChannel.BackupsCreate, async () => ({ name: await store.backupCurrent('manual') }));
  handle(IpcChannel.BackupsRestore, ({ name }) => store.restoreBackup(name));

  handle(IpcChannel.ProjectExportZip, async (_request, event) => {
    const name = `CV-Builder-project-${new Date().toISOString().slice(0, 10)}.zip`;
    let target: string;
    const testDir = testHook('CV_BUILDER_E2E_EXPORT_DIR');
    if (testDir !== undefined && testDir !== '') {
      target = join(testDir, name);
    } else {
      const parent = BrowserWindow.fromWebContents(event.sender);
      const options: Electron.SaveDialogOptions = {
        defaultPath: join(app.getPath('documents'), name),
        filters: [{ name: 'ZIP', extensions: ['zip'] }],
      };
      const picked = parent
        ? await dialog.showSaveDialog(parent, options)
        : await dialog.showSaveDialog(options);
      if (picked.canceled || picked.filePath === '') return { status: 'cancelled' } as const;
      target = picked.filePath;
    }
    try {
      const { size, themes } = await exportProjectZip(
        store,
        userThemesDir(),
        target,
        new Date(),
        userFontsDir(),
        userIconsDir(),
      );
      return { status: 'saved', fileName: basename(target), size, themes } as const;
    } catch (error) {
      return { status: 'error', message: error instanceof Error ? error.message : String(error) } as const;
    }
  });

  handle(IpcChannel.ProjectImportZip, async (_request, event) => {
    const zipPath = await pickFile(event.sender, [{ name: 'ZIP', extensions: ['zip'] }]);
    if (zipPath === null) return { status: 'cancelled' } as const;
    return importProjectZip(store, userThemesDir(), zipPath, userFontsDir(), userIconsDir());
  });

  handle(IpcChannel.ProjectImport, async ({ source }, event) => {
    let filePath: string | null;
    if (source === 'seedCandidate') {
      filePath = await findSeedCandidate();
      if (filePath === null) {
        return { status: 'error', reason: 'noCandidate', message: 'No seed file found.' } as const;
      }
    } else {
      filePath = await pickFile(event.sender, [{ name: 'JSON', extensions: ['json'] }]);
    }
    if (filePath === null) return { status: 'cancelled' } as const;
    return store.importFile(filePath);
  });

  // The starter kit: an example to fill in, its guide and an AI prompt (ADR 0023).
  handle(IpcChannel.StarterKitSave, async ({ language }, event) => {
    const name = `cv-builder-starter-${language}.zip`;
    let target: string;
    const testDir = testHook('CV_BUILDER_E2E_EXPORT_DIR');
    if (testDir !== undefined && testDir !== '') {
      target = join(testDir, name);
    } else {
      const parent = BrowserWindow.fromWebContents(event.sender);
      const options: Electron.SaveDialogOptions = {
        defaultPath: join(app.getPath('documents'), name),
        filters: [{ name: 'ZIP', extensions: ['zip'] }],
      };
      const picked = parent
        ? await dialog.showSaveDialog(parent, options)
        : await dialog.showSaveDialog(options);
      if (picked.canceled || picked.filePath === '') return { status: 'cancelled' } as const;
      target = picked.filePath;
    }
    try {
      await atomicWriteFile(target, await buildStarterKit(starterKitDir(), language));
      return { status: 'saved', fileName: basename(target) } as const;
    } catch (error) {
      return { status: 'error', message: error instanceof Error ? error.message : String(error) } as const;
    }
  });

  handle(IpcChannel.ProjectCreateEmpty, ({ locales }) => store.createEmpty(locales));

  handle(IpcChannel.ProjectRevealDataFolder, async () => {
    const error = await shell.openPath(store.dataDir);
    return { ok: error === '' };
  });

  return store;
}
