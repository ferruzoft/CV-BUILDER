import { z } from 'zod';
import { IpcChannel } from './ipc-channels';

/**
 * Zod schemas for every IPC request and response. The main process validates
 * every incoming payload against `request` before running a handler.
 */
export const ipcContract = {
  [IpcChannel.AppGetInfo]: {
    request: z.undefined(),
    response: z.object({
      name: z.string(),
      version: z.string(),
      electron: z.string(),
      chrome: z.string(),
      node: z.string(),
      platform: z.enum([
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
      ]),
      isPackaged: z.boolean(),
    }),
  },
  [IpcChannel.ShellOpenExternal]: {
    request: z.object({ url: z.string().min(1).max(2048) }).strict(),
    response: z.object({ opened: z.boolean() }),
  },
} as const satisfies Record<IpcChannel, { request: z.ZodType; response: z.ZodType }>;

export type IpcContract = typeof ipcContract;
export type IpcRequest<C extends IpcChannel> = z.input<IpcContract[C]['request']>;
export type IpcResponse<C extends IpcChannel> = z.output<IpcContract[C]['response']>;
