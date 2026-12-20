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

/** The app's licence and third-party notices (`extraResources` → legal/ when packaged). */
export function legalFiles(): { license: string; notices: string } {
  return app.isPackaged
    ? {
        license: join(process.resourcesPath, 'legal', 'LICENSE.txt'),
        notices: join(process.resourcesPath, 'legal', 'THIRD_PARTY_NOTICES.md'),
      }
    : {
        license: join(app.getAppPath(), 'LICENSE'),
        notices: join(app.getAppPath(), 'THIRD_PARTY_NOTICES.md'),
      };
}

/** The starter kit for importing: example CV, guide and AI prompt per language (ADR 0023). */
export function starterKitDir(): string {
  return app.isPackaged
    ? join(process.resourcesPath, 'starter-kit')
    : join(app.getAppPath(), 'resources', 'starter-kit');
}

/** The user's own fonts, one folder per family (ADR 0022). */
export function userFontsDir(): string {
  return join(app.getPath('userData'), 'fonts');
}

/** The user's rating icons, one JSON file per icon (ADR 0024). */
export function userIconsDir(): string {
  return join(app.getPath('userData'), 'icons');
}

/** Users add themes by copying a theme folder here. */
export function userThemesDir(): string {
  return join(app.getPath('userData'), 'themes');
}
