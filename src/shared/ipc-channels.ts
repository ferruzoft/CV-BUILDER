/**
 * IPC channel names. Kept free of runtime dependencies so the sandboxed preload
 * can import it without bundling Zod. Schemas live in ./ipc-contract.ts (main only).
 */
export const IpcChannel = {
  AppGetInfo: 'app:get-info',
  ShellOpenExternal: 'shell:open-external',
} as const;

export type IpcChannel = (typeof IpcChannel)[keyof typeof IpcChannel];
