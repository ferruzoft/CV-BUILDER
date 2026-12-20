/**
 * The CV preview in its own window (backlog item 17, ADR 0025). One window, reused: the main window opens it
 * and publishes what it must show (the document as it is in memory, so unsaved edits and theme drafts show at
 * once); main keeps the last content and forwards it. The window has the main window's security baseline, its
 * own minimal preload and only the IPC channels it needs (see `assignWindowRole`).
 *
 * Its size and position are remembered in `<userData>/preview-window.json` and used again only when they
 * still fall on a connected screen.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BrowserWindow, nativeTheme, screen, type Rectangle } from 'electron';
import { IpcEvent } from '@shared/ipc-channels';
import type { PreviewWindowContent } from '@shared/ipc-contract';
import { APP_ORIGIN } from '@shared/url-policy';
import { assignWindowRole } from './ipc';
import { secureWebPreferences } from './security';
import { atomicWriteFile, toPrettyJson } from './storage/atomic-write';

const BOUNDS_FILE = 'preview-window.json';
const DEFAULT_SIZE = { width: 900, height: 1000 };

function isBounds(value: unknown): value is Rectangle {
  if (value === null || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return ['x', 'y', 'width', 'height'].every((k) => typeof v[k] === 'number' && Number.isFinite(v[k]));
}

/** Saved bounds, if at least a corner of the window's title bar would be on a screen connected now. */
async function savedBounds(file: string): Promise<Rectangle | null> {
  try {
    const value: unknown = JSON.parse(await readFile(file, 'utf8'));
    if (!isBounds(value) || value.width < 400 || value.height < 300) return null;
    const visible = screen.getAllDisplays().some(({ workArea: a }) => {
      const top = value.y + 10;
      return (
        top >= a.y && top < a.y + a.height && value.x + value.width > a.x + 40 && value.x < a.x + a.width - 40
      );
    });
    return visible ? value : null;
  } catch {
    return null;
  }
}

export class PreviewWindowController {
  private window: BrowserWindow | null = null;
  private content: PreviewWindowContent | null = null;
  private saveTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly userDataDir: string,
    private readonly devServerUrl: string | undefined,
    /** Told when the window opens or closes (the main window shows it on its buttons). */
    private readonly onState: (open: boolean) => void,
  ) {}

  /** The window being created: a second request meanwhile waits for it (found in review: two windows). */
  private opening: Promise<void> | null = null;

  open(): Promise<void> {
    if (this.window && !this.window.isDestroyed()) {
      if (this.window.isMinimized()) this.window.restore();
      this.window.focus();
      return Promise.resolve();
    }
    this.opening ??= this.create().finally(() => {
      this.opening = null;
    });
    return this.opening;
  }

  private async create(): Promise<void> {
    const bounds = await savedBounds(join(this.userDataDir, BOUNDS_FILE));
    const window = new BrowserWindow({
      ...(bounds ?? DEFAULT_SIZE),
      minWidth: 400,
      minHeight: 300,
      show: false,
      title: 'CV Builder',
      backgroundColor: nativeTheme.shouldUseDarkColors ? '#111114' : '#f7f7f8',
      autoHideMenuBar: true,
      webPreferences: secureWebPreferences(join(__dirname, '../preload/preview.js')),
    });
    this.window = window;
    // No application menu here: its accelerators (Ctrl+Z…) would act on the CV in the main window.
    window.removeMenu();
    assignWindowRole(window.webContents, 'preview');
    window.once('ready-to-show', () => {
      window.show();
    });
    const remember = () => {
      if (this.saveTimer) clearTimeout(this.saveTimer);
      this.saveTimer = setTimeout(() => {
        if (window.isDestroyed() || window.isMinimized() || window.isMaximized()) return;
        void atomicWriteFile(join(this.userDataDir, BOUNDS_FILE), toPrettyJson(window.getBounds())).catch(
          () => undefined,
        );
      }, 400);
    };
    window.on('move', remember);
    window.on('resize', remember);
    window.on('closed', () => {
      if (this.window !== window) return;
      this.window = null;
      // A window opened later must not show this session's document before the main window publishes again.
      this.content = null;
      this.onState(false);
    });
    const url = this.devServerUrl ?? `${APP_ORIGIN}/index.html`;
    await window.loadURL(`${url}#preview`);
    this.onState(true);
  }

  /** New content from the main window; forwarded at once when the window is open. */
  publish(content: PreviewWindowContent): boolean {
    this.content = content;
    if (!this.window || this.window.isDestroyed()) return false;
    this.window.webContents.send(IpcEvent.PreviewWindowContent, content);
    return true;
  }

  /** What the window asks for when it (re)loads. */
  current(): PreviewWindowContent | null {
    return this.content;
  }

  syncBackground(): void {
    this.window?.setBackgroundColor(nativeTheme.shouldUseDarkColors ? '#111114' : '#f7f7f8');
  }

  close(): void {
    if (this.window && !this.window.isDestroyed()) this.window.close();
  }
}
