import { ipcMain, type IpcMainInvokeEvent } from 'electron';
import type { z } from 'zod';
import { ipcContract, type IpcContract, type IpcResponse } from '@shared/ipc-contract';
import type { IpcChannel } from '@shared/ipc-channels';
import { isAppUrl } from '@shared/url-policy';

type Handler<C extends IpcChannel> = (
  request: z.output<IpcContract[C]['request']>,
  event: IpcMainInvokeEvent,
) => Promise<IpcResponse<C>> | IpcResponse<C>;

export class IpcValidationError extends Error {
  override readonly name = 'IpcValidationError';
}

/**
 * Registers an `ipcMain.handle` that:
 *  1. rejects messages whose sender frame is not the app itself;
 *  2. validates the payload with the channel's Zod schema;
 *  3. validates the handler's response before returning it.
 */
export function createIpcRegistrar(devServerUrl: string | undefined) {
  return function handle<C extends IpcChannel>(channel: C, handler: Handler<C>): void {
    const { request: requestSchema, response: responseSchema } = ipcContract[channel] as {
      request: z.ZodType;
      response: z.ZodType;
    };

    ipcMain.handle(channel, async (event, payload: unknown) => {
      const frameUrl = event.senderFrame?.url;
      if (frameUrl === undefined || !isAppUrl(frameUrl, devServerUrl)) {
        throw new IpcValidationError(`Rejected IPC "${channel}" from an untrusted sender`);
      }
      const parsed = requestSchema.safeParse(payload);
      if (!parsed.success) {
        throw new IpcValidationError(`Invalid payload for IPC "${channel}"`);
      }
      const result = await handler(parsed.data as z.output<IpcContract[C]['request']>, event);
      return responseSchema.parse(result) as IpcResponse<C>;
    });
  };
}
