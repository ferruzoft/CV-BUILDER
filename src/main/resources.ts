import { join } from 'node:path';
import { app } from 'electron';

/**
 * Bundled resources. In development they live in the project; in a packaged app
 * electron-builder copies them to `process.resourcesPath` (see `extraResources`).
 */
export function fontsDir(): string {
  return app.isPackaged ? join(process.resourcesPath, 'fonts') : join(app.getAppPath(), 'resources', 'fonts');
}

export function builtinThemesDir(): string {
  return app.isPackaged ? join(process.resourcesPath, 'themes') : join(app.getAppPath(), 'themes');
}

/** Users add themes by copying a theme folder here. */
export function userThemesDir(): string {
  return join(app.getPath('userData'), 'themes');
}
