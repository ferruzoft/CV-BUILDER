import { BrowserWindow, dialog } from 'electron';
import { testHook } from './test-hooks';

/**
 * The native open dialog, or — in tests — CV_BUILDER_E2E_OPEN_FILE: a path used as the picked file, or
 * `:cancel` to act as if the dialog was cancelled. Returns null when nothing was picked.
 */
export async function pickFile(
  sender: Electron.WebContents,
  filters: Electron.FileFilter[],
): Promise<string | null> {
  const forced = testHook('CV_BUILDER_E2E_OPEN_FILE');
  if (forced !== undefined && forced !== '') return forced === ':cancel' ? null : forced;
  const parent = BrowserWindow.fromWebContents(sender);
  const options: Electron.OpenDialogOptions = { properties: ['openFile'], filters };
  const picked = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options);
  return picked.canceled ? null : (picked.filePaths[0] ?? null);
}

/**
 * Like `pickFile`, choosing several files. In tests, CV_BUILDER_E2E_OPEN_FILE may list several paths
 * separated by `|`.
 */
export async function pickFiles(
  sender: Electron.WebContents,
  filters: Electron.FileFilter[],
): Promise<string[]> {
  const forced = testHook('CV_BUILDER_E2E_OPEN_FILE');
  if (forced !== undefined && forced !== '') return forced === ':cancel' ? [] : forced.split('|');
  const parent = BrowserWindow.fromWebContents(sender);
  const options: Electron.OpenDialogOptions = { properties: ['openFile', 'multiSelections'], filters };
  const picked = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options);
  return picked.canceled ? [] : picked.filePaths;
}
