import { z } from 'zod';
import { cvDocumentSchema, localeCodeSchema } from '@core/model/schema';
import { IpcChannel } from './ipc-channels';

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

const loadResponse = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('ready'),
    document: cvDocumentSchema,
    migratedFrom: z.number().nullable(),
    backupFile: z.string().nullable(),
  }),
  z.object({
    status: z.literal('empty'),
    /** A seed file found automatically (only its name is sent; main keeps the path). */
    seedCandidate: z.object({ fileName: z.string() }).nullable(),
  }),
  z.object({
    status: z.literal('error'),
    reason: z.enum(['corrupt', 'invalid', 'newerVersion', 'io']),
    message: z.string(),
    seedCandidate: z.object({ fileName: z.string() }).nullable(),
  }),
]);

const importResponse = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('imported'),
    document: cvDocumentSchema,
    fromVersion: z.number(),
    backupFile: z.string().nullable(),
  }),
  z.object({ status: z.literal('cancelled') }),
  z.object({
    status: z.literal('error'),
    reason: z.enum(['tooLarge', 'corrupt', 'invalid', 'newerVersion', 'io', 'noCandidate']),
    message: z.string(),
  }),
]);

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
  [IpcChannel.AppFlushDone]: {
    request: z.undefined(),
    response: z.object({ ok: z.literal(true) }),
  },
  [IpcChannel.ShellOpenExternal]: {
    request: z.strictObject({ url: z.string().min(1).max(2048) }),
    response: z.object({ opened: z.boolean() }),
  },
  [IpcChannel.ProjectLoad]: {
    request: z.undefined(),
    response: loadResponse,
  },
  [IpcChannel.ProjectSave]: {
    request: z.strictObject({ document: cvDocumentSchema }),
    response: z.object({ savedAt: z.string() }),
  },
  [IpcChannel.ProjectImport]: {
    /** The renderer never sends a path: main shows a native dialog or uses the detected seed. */
    request: z.strictObject({ source: z.enum(['dialog', 'seedCandidate']) }),
    response: importResponse,
  },
  [IpcChannel.ProjectCreateEmpty]: {
    request: z.strictObject({ locales: z.array(localeCodeSchema).min(1).max(20).optional() }),
    response: z.object({ document: cvDocumentSchema, backupFile: z.string().nullable() }),
  },
  [IpcChannel.ProjectRevealDataFolder]: {
    request: z.undefined(),
    response: z.object({ ok: z.boolean() }),
  },
} as const satisfies Record<IpcChannel, { request: z.ZodType; response: z.ZodType }>;

export type IpcContract = typeof ipcContract;
export type IpcRequest<C extends IpcChannel> = z.input<IpcContract[C]['request']>;
export type IpcResponse<C extends IpcChannel> = z.output<IpcContract[C]['response']>;
