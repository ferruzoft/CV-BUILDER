import { lstat, mkdir, readFile, stat } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { app, BrowserWindow, dialog, shell } from 'electron';
import { FORMAT_EXTENSION, type ExportFormat } from '@core/export/formats';
import { safeFileName, uniqueFileNames } from '@core/export/filename';
import type { CvDocument } from '@core/model/schema';
import { allFonts, registerUserFonts, sameFamily, type FontFamily } from '@core/themes/fonts';
import { addFontFamily, loadUserFonts, MAX_FONT_FILE_BYTES } from '../fonts/font-library';
import { addIcon, loadUserIcons, MAX_SVG_FILE_BYTES, updateIcon } from '../icons/icon-library';
import type { RatingIcon } from '@core/rating/icon';
import type { Theme, ThemePatch } from '@core/themes/manifest';
import type { Variant } from '@core/variants/schema';
import { IpcChannel, IpcEvent } from '@shared/ipc-channels';
import { exportProgressSchema } from '@shared/ipc-contract';
import type { createIpcRegistrar } from '../ipc';
import { PdfPrinter } from '../render/pdf-printer';
import { builtinThemesDir, fontsDir, userFontsDir, userIconsDir, userThemesDir } from '../resources';
import { loadThemes, type ThemeRegistryResult } from '../themes/theme-registry';
import { exportThemePackage, importThemePackage } from '../themes/theme-package';
import { createUserTheme, isInside, updateUserTheme } from '../themes/theme-store';
import { pickFile, pickFiles } from '../file-dialogs';
import { ExportService } from './export-service';
import { testHook } from '../test-hooks';
import { describeError } from '../error-text';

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
  type Registry = ThemeRegistryResult & { fonts: FontFamily[]; icons: RatingIcon[] };
  let registry: Promise<Registry> | null = null;
  /** The user's fonts first (themes may name them, ADR 0022), then every theme, and the user's icons. */
  const loadRegistry = (): Promise<Registry> => {
    registry ??= (async () => {
      const userFonts = await loadUserFonts(userFontsDir());
      registerUserFonts(userFonts.fonts);
      const result = await loadThemes(builtinThemesDir(), userThemesDir());
      const userIcons = await loadUserIcons(userIconsDir());
      return {
        ...result,
        fonts: userFonts.fonts,
        icons: userIcons.icons,
        // Shown on the Themes screen: the folder's own name, not where the profile lives (SA-20261223-09).
        errors: [
          ...userFonts.errors.map((e) => ({ folder: `fonts/${basename(e.folder)}`, message: e.message })),
          ...result.errors.map((e) => ({ folder: `themes/${basename(e.folder)}`, message: e.message })),
          ...userIcons.errors.map((e) => ({ folder: `icons/${e.file}`, message: e.message })),
        ],
      };
    })();
    return registry;
  };
  const themes = async (): Promise<Theme[]> => (await loadRegistry()).themes;
  const icons = async (): Promise<RatingIcon[]> => (await loadRegistry()).icons;
  const service = new ExportService(printer, themes, fontsDir(), userFontsDir(), icons);
  const exportedPaths = new Set<string>();
  let lastDirectory: string | null = null;

  handle(IpcChannel.ThemesList, async () => {
    registry = null; // re-scan so themes copied into the folder appear without restarting
    const { themes: list, errors, icons: iconList } = await loadRegistry();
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
      fonts: allFonts().map((f) => ({
        family: f.family,
        source: f.source,
        category: f.category,
        ...(f.metricCompatibleWith ? { metricCompatibleWith: f.metricCompatibleWith } : {}),
        license: f.license,
      })),
      icons: iconList,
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
      return { status: 'error', message: describeError(error) } as const;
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

  // Share a theme as a zip, and install one (or a theme folder, picked through its manifest.json).
  handle(IpcChannel.ThemesImport, async (_request, event) => {
    const path = await pickFile(event.sender, [{ name: 'CV Builder theme', extensions: ['zip', 'json'] }]);
    if (path === null) return { status: 'cancelled' } as const;
    const { themes: list, fonts, icons: iconList } = await loadRegistry();
    const taken = list.map((t) => t.manifest.id);
    const result = await importThemePackage(
      path,
      userThemesDir(),
      taken,
      { dir: userFontsDir(), existing: fonts },
      { dir: userIconsDir(), existing: iconList },
    );
    registry = null;
    service.clearFontCache();
    return result;
  });

  handle(IpcChannel.ThemesExport, async ({ themeId }, event) => {
    const theme = (await themes()).find((t) => t.manifest.id === themeId);
    if (!theme) return { status: 'error', message: `Theme "${themeId}" not found.` } as const;
    const name = `${theme.manifest.id}.cvtheme.zip`;
    let target: string;
    const testDir = exportFolderForTests();
    if (testDir !== undefined) {
      target = join(testDir, name);
    } else {
      const parent = BrowserWindow.fromWebContents(event.sender);
      const options: Electron.SaveDialogOptions = {
        defaultPath: join(lastDirectory ?? app.getPath('documents'), name),
        filters: [{ name: 'CV Builder theme', extensions: ['zip'] }],
      };
      const picked = parent
        ? await dialog.showSaveDialog(parent, options)
        : await dialog.showSaveDialog(options);
      if (picked.canceled || picked.filePath === '') return { status: 'cancelled' } as const;
      target = picked.filePath;
    }
    try {
      await exportThemePackage(theme, target, userFontsDir(), await icons());
      lastDirectory = dirname(target);
      return { status: 'saved', fileName: basename(target) } as const;
    } catch (error) {
      return { status: 'error', message: describeError(error) } as const;
    }
  });

  // The user's fonts (ADR 0022): add a family from 1–4 files; delete one no theme uses.
  handle(IpcChannel.FontsAdd, async (_request, event) => {
    const paths = await pickFiles(event.sender, [{ name: 'TrueType', extensions: ['ttf', 'otf'] }]);
    if (paths.length === 0) return { status: 'cancelled' } as const;
    const files: { name: string; bytes: Uint8Array }[] = [];
    for (const path of paths.slice(0, 5)) {
      try {
        if ((await lstat(path)).isSymbolicLink()) {
          return { status: 'error', reason: 'notFont', message: `${basename(path)} is a link.` } as const;
        }
        if ((await stat(path)).size > MAX_FONT_FILE_BYTES) {
          return {
            status: 'error',
            reason: 'tooLarge',
            message: `${basename(path)} is larger than 10 MB.`,
          } as const;
        }
        files.push({ name: basename(path), bytes: new Uint8Array(await readFile(path)) });
      } catch (error) {
        return {
          status: 'error',
          reason: 'io',
          message: describeError(error),
        } as const;
      }
    }
    const { fonts } = await loadRegistry();
    const result = await addFontFamily(userFontsDir(), files, fonts);
    registry = null;
    service.clearFontCache();
    return result;
  });

  handle(IpcChannel.FontsDelete, async ({ family }) => {
    const { fonts, themes: list } = await loadRegistry();
    const font = fonts.find((f) => sameFamily(f.family, family));
    if (!font) return { status: 'notFound' } as const;
    const users = list.filter((t) => sameFamily(t.manifest.font, font.family));
    if (users.length > 0) return { status: 'inUse', themes: users.map((t) => t.manifest.name) } as const;
    const folder = join(userFontsDir(), font.files.regular.split('/')[0] ?? '');
    if (!isInside(userFontsDir(), folder)) return { status: 'notFound' } as const;
    await shell.trashItem(folder);
    registry = null;
    service.clearFontCache();
    return { status: 'deleted' } as const;
  });

  // The user's rating icons (ADR 0024): add one from a single-colour SVG, rename it, delete one no theme uses.
  handle(IpcChannel.IconsAdd, async (details, event) => {
    const path = await pickFile(event.sender, [{ name: 'SVG', extensions: ['svg'] }]);
    if (path === null) return { status: 'cancelled' } as const;
    let text: string;
    try {
      if ((await lstat(path)).isSymbolicLink()) {
        return { status: 'error', reason: 'notSvg', message: `${basename(path)} is a link.` } as const;
      }
      if ((await stat(path)).size > MAX_SVG_FILE_BYTES) {
        return {
          status: 'error',
          reason: 'tooLarge',
          message: `${basename(path)} is larger than 512 KB.`,
        } as const;
      }
      text = (await readFile(path, 'utf8')).replace(/^\uFEFF/, '');
    } catch (error) {
      return {
        status: 'error',
        reason: 'io',
        message: describeError(error),
      } as const;
    }
    const result = await addIcon(userIconsDir(), text, details);
    registry = null;
    return result;
  });

  handle(IpcChannel.IconsUpdate, async ({ id, ...details }) => {
    try {
      const result = await updateIcon(userIconsDir(), await icons(), id, details);
      registry = null;
      return result;
    } catch (error) {
      return { status: 'error', message: describeError(error) } as const;
    }
  });

  handle(IpcChannel.IconsDelete, async ({ id }) => {
    const { icons: iconList, themes: list } = await loadRegistry();
    if (!iconList.some((i) => i.id === id)) return { status: 'notFound' } as const;
    const users = list.filter((t) => t.manifest.ratingIcon === id);
    if (users.length > 0) return { status: 'inUse', themes: users.map((t) => t.manifest.name) } as const;
    const file = join(userIconsDir(), `${id}.json`);
    if (!isInside(userIconsDir(), file)) return { status: 'notFound' } as const;
    await shell.trashItem(file);
    registry = null;
    return { status: 'deleted' } as const;
  });

  handle(IpcChannel.ThemesOpenFolder, async () => {
    await mkdir(userThemesDir(), { recursive: true });
    return { ok: (await shell.openPath(userThemesDir())) === '' };
  });

  // Both windows print previews: the main one and the preview window (ADR 0025).
  handle(
    IpcChannel.PreviewRender,
    async ({ document, variant, themePatch }) => {
      const { pdf, pageCount, cv } = await service.preview(document, variant, themePatch);
      return { pdf, pageCount, missingTranslations: cv.missingTranslations.length };
    },
    ['main', 'preview'],
  );

  /** Builds, writes and verifies one file at `target`. */
  async function exportTo(
    target: string,
    doc: CvDocument,
    variant: Variant,
    format: ExportFormat,
    themePatch: ThemePatch | undefined,
  ) {
    const built = await service.build(doc, variant, format, themePatch ? { patch: themePatch } : {});
    const verification = await service.writeAndVerify(target, built, format);
    exportedPaths.add(target);
    return { built, verification };
  }

  function exportFolderForTests(): string | undefined {
    const testDir = testHook('CV_BUILDER_E2E_EXPORT_DIR');
    return testDir !== undefined && testDir !== '' ? testDir : undefined;
  }

  handle(IpcChannel.ExportRun, async ({ document, variant, format, fileName, themePatch }, event) => {
    const name = safeFileName(fileName, FORMAT_EXTENSION[format]);
    let target: string;
    const testDir = exportFolderForTests();
    if (testDir !== undefined) {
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
      const { built, verification } = await exportTo(target, document, variant, format, themePatch);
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
      return { status: 'error', message: describeError(error) } as const;
    }
  });

  /** One batch at a time; ExportBatchCancel stops it after the current file. */
  const batch = { running: false, cancelled: false };
  // A function, so the loop re-reads the flag that ExportBatchCancel sets meanwhile.
  const stopRequested = (): boolean => batch.cancelled;

  handle(IpcChannel.ExportBatch, async ({ document, jobs, themeDraft }, event) => {
    if (batch.running) return { status: 'busy' } as const;
    let folder = exportFolderForTests();
    if (folder === undefined) {
      const parent = BrowserWindow.fromWebContents(event.sender);
      const options: Electron.OpenDialogOptions = {
        defaultPath: lastDirectory ?? app.getPath('documents'),
        properties: ['openDirectory', 'createDirectory'],
      };
      const picked = parent
        ? await dialog.showOpenDialog(parent, options)
        : await dialog.showOpenDialog(options);
      const chosen = picked.filePaths[0];
      if (picked.canceled || chosen === undefined) return { status: 'cancelled' } as const;
      folder = chosen;
    }
    batch.running = true;
    batch.cancelled = false;
    const names = uniqueFileNames(jobs.map((j) => safeFileName(j.fileName, FORMAT_EXTENSION[j.format])));
    const results = [];
    try {
      for (const [index, job] of jobs.entries()) {
        if (stopRequested()) break;
        const fileName = names[index] ?? `CV.${FORMAT_EXTENSION[job.format]}`;
        const target = join(folder, fileName);
        const patch = themeDraft?.themeId === job.variant.themeId ? themeDraft.patch : undefined;
        const base = {
          fileName,
          path: target,
          format: job.format,
          variantName: job.variant.name,
          locale: job.variant.locale,
        };
        try {
          const { built, verification } = await exportTo(target, document, job.variant, job.format, patch);
          results.push({
            ...base,
            status: 'saved' as const,
            size: built.bytes.byteLength,
            pageCount: built.pageCount,
            verified: verification.ok,
            mismatches: verification.mismatches,
            message: '',
          });
        } catch (error) {
          results.push({
            ...base,
            status: 'error' as const,
            size: 0,
            pageCount: null,
            verified: false,
            mismatches: [],
            message: describeError(error),
          });
        }
        const last = results[results.length - 1];
        if (!event.sender.isDestroyed() && last) {
          event.sender.send(
            IpcEvent.ExportProgress,
            exportProgressSchema.parse({
              done: results.length,
              total: jobs.length,
              fileName,
              status: last.status,
            }),
          );
        }
      }
      lastDirectory = folder;
      return { status: 'done', folder, cancelled: stopRequested(), results } as const;
    } finally {
      batch.running = false;
    }
  });

  handle(IpcChannel.ExportBatchCancel, () => {
    if (!batch.running) return { ok: false };
    batch.cancelled = true;
    return { ok: true };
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
