import { mkdir } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { app, BrowserWindow, dialog, shell } from 'electron';
import { FORMAT_EXTENSION, type ExportFormat } from '@core/export/formats';
import { safeFileName } from '@core/export/filename';
import { BUNDLED_FONTS } from '@core/themes/fonts';
import type { Theme } from '@core/themes/manifest';
import { IpcChannel } from '@shared/ipc-channels';
import type { createIpcRegistrar } from '../ipc';
import { PdfPrinter } from '../render/pdf-printer';
import { builtinThemesDir, fontsDir, userThemesDir } from '../resources';
import { loadThemes, type ThemeRegistryResult } from '../themes/theme-registry';
import { createUserTheme, isInside, updateUserTheme } from '../themes/theme-store';
import { ExportService } from './export-service';

const FILTER_NAMES: Record<ExportFormat, string> = {
  pdf: 'PDF',
  docx: 'Word (DOCX)',
  html: 'HTML',
  md: 'Markdown',
  txt: 'Text',
  json: 'JSON (CV Builder)',
  jsonresume: 'JSON Resume',
};

export function registerExportHandlers(handle: ReturnType<typeof createIpcRegistrar>): { dispose(): void } {
  const printer = new PdfPrinter();
  let registry: Promise<ThemeRegistryResult> | null = null;
  const loadRegistry = (): Promise<ThemeRegistryResult> => {
    registry ??= loadThemes(builtinThemesDir(), userThemesDir());
    return registry;
  };
  const themes = async (): Promise<Theme[]> => (await loadRegistry()).themes;
  const service = new ExportService(printer, themes, fontsDir());
  const exportedPaths = new Set<string>();
  let lastDirectory: string | null = null;

  handle(IpcChannel.ThemesList, async () => {
    registry = null; // re-scan so themes copied into the folder appear without restarting
    const { themes: list, errors } = await loadRegistry();
    return {
      themes: list.map((t) => ({
        id: t.manifest.id,
        name: t.manifest.name,
        ...(t.manifest.description ? { description: t.manifest.description } : {}),
        source: t.source,
        layout: t.manifest.layout,
        ratingStyle: t.manifest.ratingStyle,
        manifest: t.manifest,
      })),
      fonts: BUNDLED_FONTS.map((f) => ({
        family: f.family,
        category: f.category,
        ...(f.metricCompatibleWith ? { metricCompatibleWith: f.metricCompatibleWith } : {}),
        license: f.license,
      })),
      errors,
    };
  });

  handle(IpcChannel.ThemesSave, async ({ themeId, patch, mode, name }) => {
    try {
      const all = await themes();
      const theme = all.find((t) => t.manifest.id === themeId);
      if (!theme) return { status: 'error', message: `Theme "${themeId}" not found.` } as const;
      const manifest =
        mode === 'update'
          ? await updateUserTheme(userThemesDir(), theme, patch)
          : await createUserTheme(
              userThemesDir(),
              theme,
              patch,
              name ?? `${theme.manifest.id} copy`,
              all.map((t) => t.manifest.id),
            );
      registry = null;
      return { status: 'saved', themeId: manifest.id } as const;
    } catch (error) {
      return { status: 'error', message: error instanceof Error ? error.message : String(error) } as const;
    }
  });

  handle(IpcChannel.ThemesDelete, async ({ themeId }) => {
    const theme = (await themes()).find((t) => t.manifest.id === themeId);
    // Only user themes inside the user folder; moved to the OS trash (recoverable).
    if (theme?.source !== 'user' || theme.dir === undefined || !isInside(userThemesDir(), theme.dir)) {
      return { ok: false };
    }
    await shell.trashItem(theme.dir);
    registry = null;
    return { ok: true };
  });

  handle(IpcChannel.ThemesOpenFolder, async () => {
    await mkdir(userThemesDir(), { recursive: true });
    return { ok: (await shell.openPath(userThemesDir())) === '' };
  });

  handle(IpcChannel.PreviewRender, async ({ document, variant, themePatch }) => {
    const { pdf, pageCount, cv } = await service.preview(document, variant, themePatch);
    return { pdf, pageCount, missingTranslations: cv.missingTranslations.length };
  });

  handle(IpcChannel.ExportRun, async ({ document, variant, format, fileName, themePatch }, event) => {
    const name = safeFileName(fileName, FORMAT_EXTENSION[format]);
    let target: string;
    const testDir = process.env.CV_BUILDER_E2E_EXPORT_DIR;
    if (testDir !== undefined && testDir !== '') {
      target = join(testDir, name);
    } else {
      const parent = BrowserWindow.fromWebContents(event.sender);
      const options: Electron.SaveDialogOptions = {
        defaultPath: join(lastDirectory ?? app.getPath('documents'), name),
        filters: [{ name: FILTER_NAMES[format], extensions: [FORMAT_EXTENSION[format]] }],
      };
      const picked = parent
        ? await dialog.showSaveDialog(parent, options)
        : await dialog.showSaveDialog(options);
      if (picked.canceled || picked.filePath === '') return { status: 'cancelled' } as const;
      target = picked.filePath;
    }
    try {
      const built = await service.build(document, variant, format, themePatch ? { patch: themePatch } : {});
      const verification = await service.writeAndVerify(target, built, format);
      exportedPaths.add(target);
      lastDirectory = dirname(target);
      return {
        status: 'saved',
        path: target,
        fileName: basename(target),
        size: built.bytes.byteLength,
        pageCount: built.pageCount,
        verification,
        skippedProperties: built.skippedProperties,
        missingTranslations: built.cv.missingTranslations.length,
      } as const;
    } catch (error) {
      return { status: 'error', message: error instanceof Error ? error.message : String(error) } as const;
    }
  });

  handle(IpcChannel.ExportReveal, ({ path }) => {
    if (!exportedPaths.has(path)) return { ok: false };
    shell.showItemInFolder(path);
    return { ok: true };
  });

  return {
    dispose: () => {
      printer.dispose();
    },
  };
}
