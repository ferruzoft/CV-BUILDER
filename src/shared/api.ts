import type { IpcChannel } from './ipc-channels';
import type { IpcResponse } from './ipc-contract';

/**
 * The only surface the renderer can use to talk to the main process.
 * Exposed by the preload as `window.cvApi` through contextBridge.
 */
export interface CvApi {
  getAppInfo(): Promise<IpcResponse<typeof IpcChannel.AppGetInfo>>;
  openExternal(url: string): Promise<IpcResponse<typeof IpcChannel.ShellOpenExternal>>;
}
