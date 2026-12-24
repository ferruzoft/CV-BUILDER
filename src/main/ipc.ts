import { ipcMain, type IpcMainInvokeEvent } from 'electron';
import type { z } from 'zod';
import { ipcContract, type IpcContract, type IpcResponse } from '@shared/ipc-contract';
import type { IpcChannel } from '@shared/ipc-channels';
import { isAppUrl } from '@shared/url-policy';
import { describeError } from './error-text';

type Handler<C extends IpcChannel> = (
  request: z.output<IpcContract[C]['request']>,
  event: IpcMainInvokeEvent,
) => Promise<IpcResponse<C>> | IpcResponse<C>;

export class IpcValidationError extends Error {
  override readonly name = 'IpcValidationError';
}

/** The app's windows that may call main: the main window, the preview window (ADR 0025) and the manual (ADR 0027). */
export type WindowRole = 'main' | 'preview' | 'manual';

/** webContents id → role. A sender without a role (any other page or window) is refused. */
const roles = new Map<number, WindowRole>();

export function assignWindowRole(contents: Electron.WebContents, role: WindowRole): void {
  const id = contents.id;
  roles.set(id, role);
  contents.once('destroyed', () => {
    roles.delete(id);
  });
}

/**
 * Registers an `ipcMain.handle` that:
 *  1. rejects messages whose sender frame is not the app itself, or whose window may not use the channel
 *     (by default only the main window: the preview window gets the few channels it needs);
 *  2. validates the payload with the channel's Zod schema;
 *  3. validates the handler's response before returning it.
 */
export function createIpcRegistrar(devServerUrl: string | undefined) {
  return function handle<C extends IpcChannel>(
    channel: C,
    handler: Handler<C>,
    allowed: readonly WindowRole[] = ['main'],
  ): void {
    const { request: requestSchema, response: responseSchema } = ipcContract[channel] as {
      request: z.ZodType;
      response: z.ZodType;
    };

    ipcMain.handle(channel, async (event, payload: unknown) => {
      const frameUrl = event.senderFrame?.url;
      if (frameUrl === undefined || !isAppUrl(frameUrl, devServerUrl)) {
        throw new IpcValidationError(`Rejected IPC "${channel}" from an untrusted sender`);
      }
      const role = roles.get(event.sender.id);
      if (role === undefined || !allowed.includes(role)) {
        throw new IpcValidationError(`Rejected IPC "${channel}" from a window that may not use it`);
      }
      const parsed = requestSchema.safeParse(payload);
      if (!parsed.success) {
        throw new IpcValidationError(`Invalid payload for IPC "${channel}"`);
      }
      let result: unknown;
      try {
        result = await handler(parsed.data as z.output<IpcContract[C]['request']>, event);
      } catch (error) {
        // Only the message crosses to the window, which may show it: without absolute paths (SA-20261223-09).
        throw new Error(describeError(error), { cause: error });
      }
      const reply = responseSchema.safeParse(result);
      if (!reply.success) {
        // The window may show this: the validator's own output is for the log (SA-20261223-30).
        console.error(`Invalid reply for IPC "${channel}"`, reply.error.issues.slice(0, 5));
        throw new Error(`Invalid reply for IPC "${channel}"`);
      }
      return reply.data as IpcResponse<C>;
    });
  };
}
