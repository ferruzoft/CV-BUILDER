import { z } from 'zod';
import { EXPORT_FORMATS } from '@core/export/formats';
import { LEFT_OUT_CODES, PROBLEM_CODES } from '@core/import/problem-codes';
import { MAX_PROBLEMS } from '@core/import/problems';
import {
  cvDocumentPayloadSchema,
  idSchema,
  localeCodeSchema,
  localizedTextSchema,
  variantPayloadSchema,
} from '@core/model/schema';
import { MAX_ICON_NAME, MAX_ICON_UNIT, ratingIconSchema } from '@core/rating/icon';
import { LAYOUTS, themeManifestSchema, themePatchSchema } from '@core/themes/manifest';
import { RATING_STYLES } from '@core/variants/schema';
import { IpcChannel } from './ipc-channels';
import { APPEARANCES, READINESS_MILESTONE_VALUES, UI_LANGUAGES } from './preferences';

/**
 * Zod schemas for every IPC request and response. The main process validates
 * every incoming payload against `request` before running a handler, and every
 * outgoing value against `response`.
 */

const platformSchema = z.enum([
  'win32',
  'darwin',
  'linux',
  'aix',
  'freebsd',
  'openbsd',
  'sunos',
  'android',
  'cygwin',
  'netbsd',
  'haiku',
]);

const preferencesSchema = z.strictObject({
  language: z.enum(UI_LANGUAGES).nullable(),
  appearance: z.enum(APPEARANCES),
  tutorialDone: z.boolean(),
  readinessMilestone: z.union(READINESS_MILESTONE_VALUES.map((v) => z.literal(v))),
});

/** Something about an imported file, as src/core/import describes it: words of the file, already clipped. */
const locatedInFile = {
  params: z.record(z.string(), z.union([z.string().max(600), z.number()])),
  where: z
    .array(z.strictObject({ key: z.union([z.string(), z.number()]), name: z.string().optional() }))
    .max(50),
  line: z.number().optional(),
  column: z.number().optional(),
  excerpt: z.string().max(200).optional(),
};
const importProblem = z.strictObject({ code: z.enum(PROBLEM_CODES), ...locatedInFile });

/** What an accepted file had that is not in the project (ADR 0042). */
const leftOut = z.strictObject({
  items: z.array(z.strictObject({ code: z.enum(LEFT_OUT_CODES), ...locatedInFile })).max(MAX_PROBLEMS),
  count: z.number(),
});

/** Every response that says a file could not be read carries what to fix in it, when that is known (ADR 0040). */
const importFailure = {
  status: z.literal('error'),
  message: z.string(),
  problems: z.array(importProblem).max(MAX_PROBLEMS),
  problemCount: z.number(),
};

const loadResponse = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('ready'),
    document: cvDocumentPayloadSchema,
    migratedFrom: z.number().nullable(),
    backupFile: z.string().nullable(),
  }),
  z.object({
    status: z.literal('empty'),
    /** The file offered by CV_BUILDER_E2E_IMPORT (only its name is sent; main keeps the path). */
    seedCandidate: z.object({ fileName: z.string() }).nullable(),
  }),
  z.object({
    ...importFailure,
    reason: z.enum(['tooLarge', 'corrupt', 'invalid', 'newerVersion', 'io']),
    seedCandidate: z.object({ fileName: z.string() }).nullable(),
  }),
]);

const importResponse = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('imported'),
    document: cvDocumentPayloadSchema,
    fromVersion: z.number(),
    format: z.enum(['cvBuilder', 'jsonResume']),
    backupFile: z.string().nullable(),
    leftOut,
  }),
  z.object({ status: z.literal('cancelled') }),
  z.object({
    ...importFailure,
    reason: z.enum(['tooLarge', 'corrupt', 'invalid', 'newerVersion', 'io', 'noCandidate']),
  }),
]);

const backupInfo = z.object({
  name: z.string(),
  reason: z.string(),
  createdAt: z.string(),
  size: z.number(),
});

/**
 * What the preview window shows (ADR 0025): one pane, or the two compared variants, each with the document as
 * it is in the main window (unsaved edits included) and the theme editor's unsaved changes.
 */
export const previewWindowContentSchema = z.strictObject({
  title: z.string().max(300),
  language: z.enum(UI_LANGUAGES),
  panes: z
    .array(
      z.strictObject({
        title: z.string().max(200),
        document: cvDocumentPayloadSchema,
        variant: variantPayloadSchema,
        themePatch: themePatchSchema.optional(),
      }),
    )
    .max(2),
});
export type PreviewWindowContent = z.infer<typeof previewWindowContentSchema>;

/** Name and unit names of a rating icon, as the user types them (ADR 0024). */
const iconDetails = z.strictObject({
  name: z.string().trim().min(1).max(MAX_ICON_NAME),
  units: z.partialRecord(z.enum(['en', 'es', 'pt']), z.string().max(MAX_ICON_UNIT)),
});

const zipImportResponse = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('imported'),
    document: cvDocumentPayloadSchema,
    fromVersion: z.number(),
    format: z.enum(['cvBuilder', 'jsonResume']),
    backupFile: z.string().nullable(),
    leftOut,
    themesImported: z.array(z.string()),
    themesSkipped: z.array(z.string()),
    fontsImported: z.array(z.string()),
    iconsImported: z.array(z.string()),
  }),
  z.object({ status: z.literal('cancelled') }),
  z.object({
    ...importFailure,
    reason: z.enum(['tooLarge', 'corrupt', 'invalid', 'newerVersion', 'io']),
  }),
]);

const themeSummary = z.object({
  id: z.string(),
  name: localizedTextSchema,
  description: localizedTextSchema.optional(),
  source: z.enum(['builtin', 'user']),
  layout: z.enum(LAYOUTS),
  ratingStyle: z.enum(RATING_STYLES),
  manifest: themeManifestSchema,
});

const fontSummary = z.object({
  family: z.string(),
  /** `user`: added by the user (ADR 0022). */
  source: z.enum(['bundled', 'user']),
  category: z.enum(['sans-serif', 'serif']),
  metricCompatibleWith: z.string().optional(),
  license: z.string(),
});

const pdfRead = z.object({
  title: z.string(),
  author: z.string(),
  subject: z.string(),
  keywords: z.string(),
  creator: z.string(),
  producer: z.string(),
  creationDate: z.string().nullable(),
  modificationDate: z.string().nullable(),
  language: z.string(),
  customProperties: z.array(z.object({ key: z.string(), value: z.string() })),
  hasXmp: z.boolean(),
  xmpTitle: z.string(),
  tagged: z.boolean(),
  pageCount: z.number(),
});

const docxRead = z.object({
  title: z.string(),
  subject: z.string(),
  author: z.string(),
  keywords: z.string(),
  description: z.string(),
  lastModifiedBy: z.string(),
  category: z.string(),
  language: z.string(),
  application: z.string(),
  created: z.string(),
  modified: z.string(),
  customProperties: z.array(z.object({ key: z.string(), value: z.string() })),
  embeddedFonts: z.array(z.string()),
  pictures: z.number(),
  picturesWithAltText: z.number(),
});

const exportResponse = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('saved'),
    path: z.string(),
    fileName: z.string(),
    size: z.number(),
    pageCount: z.number().nullable(),
    verification: z.object({
      ok: z.boolean(),
      mismatches: z.array(z.object({ field: z.string(), expected: z.string(), actual: z.string() })),
      pdf: pdfRead.nullable(),
      docx: docxRead.nullable(),
    }),
    skippedProperties: z.array(z.string()),
    missingTranslations: z.number(),
  }),
  z.object({ status: z.literal('cancelled') }),
  z.object({ status: z.literal('error'), message: z.string() }),
]);

const batchResult = z.object({
  fileName: z.string(),
  path: z.string(),
  format: z.enum(EXPORT_FORMATS),
  variantName: z.string(),
  locale: z.string(),
  status: z.enum(['saved', 'error']),
  size: z.number(),
  pageCount: z.number().nullable(),
  verified: z.boolean(),
  mismatches: z.array(z.object({ field: z.string(), expected: z.string(), actual: z.string() })),
  message: z.string(),
});

/** Payload of IpcEvent.ExportProgress (validated in main before sending). */
export const exportProgressSchema = z.object({
  done: z.number(),
  total: z.number(),
  fileName: z.string(),
  status: z.enum(['saved', 'error']),
});

export const ipcContract = {
  [IpcChannel.AppGetInfo]: {
    request: z.undefined(),
    response: z.object({
      name: z.string(),
      version: z.string(),
      electron: z.string(),
      chrome: z.string(),
      node: z.string(),
      platform: platformSchema,
      isPackaged: z.boolean(),
    }),
  },
  [IpcChannel.PreferencesGet]: {
    request: z.undefined(),
    response: preferencesSchema,
  },
  [IpcChannel.PreferencesSet]: {
    /** Only the fields being changed. */
    request: z
      .strictObject({
        language: z.enum(UI_LANGUAGES).optional(),
        appearance: z.enum(APPEARANCES).optional(),
        tutorialDone: z.boolean().optional(),
        readinessMilestone: z.union(READINESS_MILESTONE_VALUES.map((v) => z.literal(v))).optional(),
      })
      .refine((p) => Object.values(p).some((v) => v !== undefined)),
    response: preferencesSchema,
  },
  [IpcChannel.AppGetLegal]: {
    request: z.undefined(),
    /** The app's licence and the third-party notices, as shipped (ADR 0017); null when a file is missing. */
    response: z.strictObject({
      license: z.string().max(20_000).nullable(),
      notices: z.string().max(2_000_000).nullable(),
    }),
  },
  [IpcChannel.AppTakeVersionChange]: {
    request: z.undefined(),
    response: z.strictObject({
      change: z
        .strictObject({
          from: z.string().max(60).nullable(),
          to: z.string().max(60),
          kind: z.enum(['updated', 'older']),
        })
        .nullable(),
      /** The portable: it shares its data with an installed CV Builder. */
      portable: z.boolean(),
    }),
  },
  [IpcChannel.AppFlushDone]: {
    request: z.undefined(),
    response: z.object({ ok: z.literal(true) }),
  },
  [IpcChannel.ShellOpenExternal]: {
    request: z.strictObject({ url: z.string().min(1).max(2048) }),
    response: z.object({ opened: z.boolean() }),
  },
  [IpcChannel.ClipboardWriteText]: {
    request: z.strictObject({ text: z.string().min(1).max(20_000) }),
    response: z.object({ ok: z.boolean() }),
  },
  [IpcChannel.ProjectLoad]: {
    request: z.undefined(),
    response: loadResponse,
  },
  [IpcChannel.ProjectSave]: {
    request: z.strictObject({ document: cvDocumentPayloadSchema }),
    response: z.object({ savedAt: z.string() }),
  },
  [IpcChannel.StarterKitSave]: {
    /** Main shows the save dialog; the kit is in this interface language. */
    request: z.strictObject({ language: z.enum(UI_LANGUAGES) }),
    response: z.discriminatedUnion('status', [
      z.object({ status: z.literal('saved'), fileName: z.string() }),
      z.object({ status: z.literal('cancelled') }),
      z.object({ status: z.literal('error'), message: z.string() }),
    ]),
  },
  [IpcChannel.ProjectImport]: {
    /** The renderer never sends a path: main shows a native dialog or uses the file offered by CV_BUILDER_E2E_IMPORT. */
    request: z.strictObject({ source: z.enum(['dialog', 'seedCandidate']) }),
    response: importResponse,
  },
  [IpcChannel.ProjectCreateEmpty]: {
    request: z.strictObject({ locales: z.array(localeCodeSchema).min(1).max(20).optional() }),
    response: z.object({ document: cvDocumentPayloadSchema, backupFile: z.string().nullable() }),
  },
  [IpcChannel.ProjectRevealDataFolder]: {
    request: z.undefined(),
    response: z.object({ ok: z.boolean() }),
  },
  [IpcChannel.ProjectExportZip]: {
    request: z.undefined(),
    response: z.discriminatedUnion('status', [
      z.object({
        status: z.literal('saved'),
        fileName: z.string(),
        size: z.number(),
        themes: z.array(z.string()),
      }),
      z.object({ status: z.literal('cancelled') }),
      z.object({ status: z.literal('error'), message: z.string() }),
    ]),
  },
  [IpcChannel.ProjectImportZip]: {
    /** No path from the renderer: main shows the open dialog. */
    request: z.undefined(),
    response: zipImportResponse,
  },
  [IpcChannel.BackupsList]: {
    request: z.undefined(),
    response: z.array(backupInfo),
  },
  [IpcChannel.BackupsCreate]: {
    request: z.undefined(),
    response: z.object({ name: z.string().nullable() }),
  },
  [IpcChannel.BackupsRestore]: {
    /** A backup NAME as listed by BackupsList (main rejects anything else). */
    request: z.strictObject({ name: z.string().min(1).max(200) }),
    response: importResponse,
  },
  [IpcChannel.ThemesList]: {
    request: z.undefined(),
    response: z.object({
      themes: z.array(themeSummary),
      fonts: z.array(fontSummary),
      /** The user's rating icons (ADR 0024), for pickers and previews. */
      icons: z.array(ratingIconSchema),
      errors: z.array(z.object({ folder: z.string(), message: z.string() })),
    }),
  },
  [IpcChannel.ThemesSave]: {
    request: z.strictObject({
      themeId: idSchema,
      patch: themePatchSchema,
      /** `update` only for user themes; built-in themes are saved as a new copy. */
      mode: z.enum(['update', 'new']),
      name: z.string().trim().min(1).max(60).optional(),
    }),
    response: z.discriminatedUnion('status', [
      z.object({ status: z.literal('saved'), themeId: z.string() }),
      z.object({ status: z.literal('error'), message: z.string() }),
    ]),
  },
  [IpcChannel.ThemesDelete]: {
    request: z.strictObject({ themeId: idSchema }),
    response: z.object({ ok: z.boolean() }),
  },
  [IpcChannel.ThemesImport]: {
    /** Main shows the open dialog (a theme zip, or a theme folder's manifest.json); the renderer sends nothing. */
    request: z.undefined(),
    response: z.discriminatedUnion('status', [
      z.object({
        status: z.literal('imported'),
        id: z.string(),
        name: localizedTextSchema,
        renamedFrom: z.string().nullable(),
        /** The theme brought its font (ADR 0022), now among the user's fonts. */
        fontAdded: z.string().nullable(),
        /** The theme brought its rating icon (ADR 0024), now among the user's icons. */
        iconAdded: z.string().nullable(),
      }),
      z.object({ status: z.literal('cancelled') }),
      z.object({
        status: z.literal('error'),
        reason: z.enum([
          'tooLarge',
          'corrupt',
          'invalid',
          'notTheme',
          'remoteContent',
          'hiddenText',
          'fontUnavailable',
          'io',
        ]),
        message: z.string(),
        font: z.string().optional(),
      }),
    ]),
  },
  [IpcChannel.ThemesExport]: {
    request: z.strictObject({ themeId: idSchema }),
    response: z.discriminatedUnion('status', [
      z.object({ status: z.literal('saved'), fileName: z.string() }),
      z.object({ status: z.literal('cancelled') }),
      z.object({ status: z.literal('error'), message: z.string() }),
    ]),
  },
  [IpcChannel.FontsAdd]: {
    /** Main shows the open dialog (1–4 .ttf files of one family); the renderer sends nothing. */
    request: z.undefined(),
    response: z.discriminatedUnion('status', [
      z.object({
        status: z.literal('added'),
        family: z.string(),
        styles: z.array(z.enum(['regular', 'bold', 'italic', 'boldItalic'])),
      }),
      z.object({ status: z.literal('cancelled') }),
      z.object({
        status: z.literal('error'),
        reason: z.enum([
          'notFont',
          'postscriptOutlines',
          'restricted',
          'missingCharacters',
          'mixedFamilies',
          'noRegular',
          'duplicateStyle',
          'bundled',
          'exists',
          'tooLarge',
          'io',
        ]),
        message: z.string(),
        detail: z.array(z.string()).optional(),
      }),
    ]),
  },
  [IpcChannel.FontsDelete]: {
    request: z.strictObject({ family: z.string().min(1).max(100) }),
    response: z.discriminatedUnion('status', [
      z.object({ status: z.literal('deleted') }),
      /** Themes that still use it (their names); nothing is deleted. */
      z.object({ status: z.literal('inUse'), themes: z.array(localizedTextSchema) }),
      z.object({ status: z.literal('notFound') }),
    ]),
  },
  [IpcChannel.IconsAdd]: {
    /** Main shows the open dialog (one .svg file); the renderer sends the icon's name and unit names. */
    request: iconDetails,
    response: z.discriminatedUnion('status', [
      z.object({ status: z.literal('added'), icon: ratingIconSchema }),
      z.object({ status: z.literal('cancelled') }),
      z.object({
        status: z.literal('error'),
        reason: z.enum([
          'notSvg',
          'noShapes',
          'strokesOnly',
          'tooComplex',
          'badPath',
          'aspect',
          'tooLarge',
          'invalid',
          'io',
        ]),
        message: z.string(),
      }),
    ]),
  },
  [IpcChannel.IconsUpdate]: {
    request: iconDetails.extend({ id: idSchema }),
    response: z.discriminatedUnion('status', [
      z.object({ status: z.literal('saved'), icon: ratingIconSchema }),
      z.object({ status: z.literal('notFound') }),
      z.object({ status: z.literal('error'), message: z.string() }),
    ]),
  },
  [IpcChannel.IconsDelete]: {
    request: z.strictObject({ id: idSchema }),
    response: z.discriminatedUnion('status', [
      z.object({ status: z.literal('deleted') }),
      /** Themes whose default icon it is (their names); nothing is deleted. */
      z.object({ status: z.literal('inUse'), themes: z.array(localizedTextSchema) }),
      z.object({ status: z.literal('notFound') }),
    ]),
  },
  [IpcChannel.ThemesOpenFolder]: {
    request: z.undefined(),
    response: z.object({ ok: z.boolean() }),
  },
  [IpcChannel.PreviewWindowOpen]: {
    request: z.undefined(),
    response: z.object({ ok: z.boolean() }),
  },
  [IpcChannel.PreviewWindowPublish]: {
    request: previewWindowContentSchema,
    /** false when no preview window is open (nothing was sent). */
    response: z.object({ delivered: z.boolean() }),
  },
  [IpcChannel.PreviewWindowCurrent]: {
    request: z.undefined(),
    response: previewWindowContentSchema.nullable(),
  },
  [IpcChannel.ManualOpen]: {
    /** A chapter file name such as `03-variants`; without it, the manual opens at its start. */
    request: z.strictObject({
      chapter: z
        .string()
        .max(40)
        .regex(/^\d{2}-[a-z0-9-]+$/)
        .optional(),
    }),
    response: z.object({ ok: z.boolean() }),
  },
  [IpcChannel.ManualCurrent]: {
    request: z.undefined(),
    response: z.object({ language: z.enum(UI_LANGUAGES), chapter: z.string().nullable() }).nullable(),
  },
  [IpcChannel.PreviewRender]: {
    request: z.strictObject({
      document: cvDocumentPayloadSchema,
      variant: variantPayloadSchema,
      /** Unsaved theme-editor changes applied on top of the variant's theme. */
      themePatch: themePatchSchema.optional(),
    }),
    response: z.object({
      pdf: z.instanceof(Uint8Array),
      pageCount: z.number(),
      missingTranslations: z.number(),
    }),
  },
  [IpcChannel.ExportRun]: {
    request: z.strictObject({
      document: cvDocumentPayloadSchema,
      variant: variantPayloadSchema,
      format: z.enum(EXPORT_FORMATS),
      themePatch: themePatchSchema.optional(),
      /** A bare file name proposed by the renderer; main never accepts a directory from it. */
      fileName: z.string().min(1).max(255),
    }),
    response: exportResponse,
  },
  [IpcChannel.ExportBatch]: {
    request: z.strictObject({
      document: cvDocumentPayloadSchema,
      /** Each job: a variant (already in the language to export), a format and a bare file name. */
      jobs: z
        .array(
          z.strictObject({
            variant: variantPayloadSchema,
            format: z.enum(EXPORT_FORMATS),
            fileName: z.string().min(1).max(255),
          }),
        )
        .min(1)
        .max(200),
      /** Unsaved theme-editor changes, applied to the jobs that use that theme. */
      themeDraft: z.strictObject({ themeId: idSchema, patch: themePatchSchema }).optional(),
    }),
    response: z.discriminatedUnion('status', [
      z.object({
        status: z.literal('done'),
        folder: z.string(),
        /** True when the user stopped the queue; `results` holds the files written until then. */
        cancelled: z.boolean(),
        results: z.array(batchResult),
      }),
      z.object({ status: z.literal('cancelled') }),
      z.object({ status: z.literal('busy') }),
    ]),
  },
  [IpcChannel.ExportBatchCancel]: {
    request: z.undefined(),
    response: z.object({ ok: z.boolean() }),
  },
  [IpcChannel.ExportReveal]: {
    /** Only paths exported in this session can be revealed. */
    request: z.strictObject({ path: z.string().min(1).max(4096) }),
    response: z.object({ ok: z.boolean() }),
  },
} as const satisfies Record<IpcChannel, { request: z.ZodType; response: z.ZodType }>;

export type IpcContract = typeof ipcContract;
export type IpcRequest<C extends IpcChannel> = z.input<IpcContract[C]['request']>;
export type IpcResponse<C extends IpcChannel> = z.output<IpcContract[C]['response']>;
