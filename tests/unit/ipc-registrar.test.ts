import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IpcChannel } from '@shared/ipc-channels';
import { APP_ORIGIN } from '@shared/url-policy';

type Listener = (event: unknown, payload: unknown) => Promise<unknown>;
const handlers = new Map<string, Listener>();
vi.mock('electron', () => ({
  ipcMain: {
    handle: (channel: string, listener: Listener) => {
      handlers.set(channel, listener);
    },
  },
}));

const { assignWindowRole, createIpcRegistrar } = await import('../../src/main/ipc');

/** A stand-in for a window's webContents: an id, and the 'destroyed' event the registry listens to. */
function contents(id: number) {
  const listeners: (() => void)[] = [];
  return {
    id,
    once: (_event: string, callback: () => void) => {
      listeners.push(callback);
    },
    destroy: () => {
      for (const l of listeners) l();
    },
  };
}

const call = (
  channel: string,
  sender: { id: number },
  url = `${APP_ORIGIN}/index.html`,
  payload?: unknown,
) => {
  const listener = handlers.get(channel);
  if (!listener) throw new Error(`no handler for ${channel}`);
  return listener({ sender, senderFrame: { url } }, payload);
};

describe('IPC gate by window (ADR 0025)', () => {
  const main = contents(1);
  const preview = contents(2);

  beforeEach(() => {
    handlers.clear();
    assignWindowRole(main as unknown as Electron.WebContents, 'main');
    assignWindowRole(preview as unknown as Electron.WebContents, 'preview');
    const handle = createIpcRegistrar(undefined);
    handle(IpcChannel.PreviewWindowOpen, () => ({ ok: true }));
    handle(IpcChannel.PreviewWindowCurrent, () => null, ['preview']);
  });

  it("a reply that does not match its contract is a short message, not the validator's output (SA-20261223-30)", async () => {
    createIpcRegistrar(undefined)(IpcChannel.PreviewWindowOpen, () => ({ ok: 'no' }) as never);
    await expect(call(IpcChannel.PreviewWindowOpen, main)).rejects.toThrow(
      /^Invalid reply for IPC "[\w:-]+"$/,
    );
  });

  it('serves each window only the channels it may use (by default the main window alone)', async () => {
    await expect(call(IpcChannel.PreviewWindowOpen, main)).resolves.toEqual({ ok: true });
    await expect(
      call(IpcChannel.PreviewWindowOpen, preview, `${APP_ORIGIN}/index.html#preview`),
    ).rejects.toThrow(/may not use it/);
    await expect(
      call(IpcChannel.PreviewWindowCurrent, preview, `${APP_ORIGIN}/index.html#preview`),
    ).resolves.toBeNull();
    await expect(call(IpcChannel.PreviewWindowCurrent, main)).rejects.toThrow(/may not use it/);
  });

  it('refuses windows without a role, pages that are not the app, and windows that are gone', async () => {
    await expect(call(IpcChannel.PreviewWindowOpen, contents(3))).rejects.toThrow(/may not use it/);
    await expect(call(IpcChannel.PreviewWindowOpen, main, 'https://example.com/')).rejects.toThrow(
      /untrusted/,
    );
    preview.destroy();
    await expect(
      call(IpcChannel.PreviewWindowCurrent, preview, `${APP_ORIGIN}/index.html#preview`),
    ).rejects.toThrow(/may not use it/);
  });

  it('still validates payloads after the window check', async () => {
    await expect(
      call(IpcChannel.PreviewWindowOpen, main, `${APP_ORIGIN}/index.html`, { extra: 1 }),
    ).rejects.toThrow(/Invalid payload/);
  });
});

describe('errors thrown by a handler (SA-20261223-09, found in review)', () => {
  it('reach the window without absolute paths', async () => {
    handlers.clear();
    const main = contents(7);
    assignWindowRole(main as unknown as Electron.WebContents, 'main');
    const handle = createIpcRegistrar(undefined);
    handle(IpcChannel.PreviewWindowOpen, () => {
      throw Object.assign(
        new Error(
          "ENOENT: no such file or directory, rename 'C:\\Users\\someone\\AppData\\Roaming\\CV Builder\\data\\cv.json' -> 'C:\\Users\\someone\\AppData\\Roaming\\CV Builder\\data\\backups\\cv-before-new.json'",
        ),
        { code: 'ENOENT' },
      );
    });
    const error = await call(IpcChannel.PreviewWindowOpen, main).then(
      () => null,
      (e: unknown) => e as Error,
    );
    expect(error?.message).toBe(
      "ENOENT: no such file or directory, rename 'cv.json' -> 'cv-before-new.json'",
    );
  });
});
