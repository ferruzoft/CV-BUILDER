/**
 * The user manual in its own window (backlog item 18, ADR 0027): one window, reused, opened from Home, the
 * welcome screen or Help → User manual (F1). The pages and pictures ship inside the app, so it works offline;
 * the window asks main only which language and chapter to show, and to open the manual's own links in the browser.
 * Same security baseline as the other windows; size and place remembered in `<userData>/manual-window.json`.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BrowserWindow, nativeTheme, screen, type Rectangle } from 'electron';
import { IpcEvent } from '@shared/ipc-channels';
import type { UiLanguage } from '@shared/preferences';
import { APP_ORIGIN } from '@shared/url-policy';
import { assignWindowRole } from './ipc';
import { openManualLinksInBrowser, secureWebPreferences } from './security';
import { atomicWriteFile, toPrettyJson } from './storage/atomic-write';

const BOUNDS_FILE = 'manual-window.json';
const DEFAULT_SIZE = { width: 1100, height: 860 };

export interface ManualView {
  language: UiLanguage;
  /** A chapter file name (`03-variants`), or null for the first one. */
  chapter: string | null;
}

async function savedBounds(file: string): Promise<Rectangle | null> {
  try {
    const value = JSON.parse(await readFile(file, 'utf8')) as Partial<Rectangle> | null;
    const { x, y, width, height } = value ?? {};
    if (![x, y, width, height].every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
    const b = { x, y, width, height } as Rectangle;
    if (b.width < 500 || b.height < 400) return null;
    const visible = screen.getAllDisplays().some(({ workArea: a }) => {
      const top = b.y + 10;
      return top >= a.y && top < a.y + a.height && b.x + b.width > a.x + 40 && b.x < a.x + a.width - 40;
    });
    return visible ? b : null;
  } catch {
    return null;
  }
}

export class ManualWindowController {
  private window: BrowserWindow | null = null;
  private view: ManualView | null = null;
  private opening: Promise<void> | null = null;
  private saveTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly userDataDir: string,
    private readonly devServerUrl: string | undefined,
  ) {}

  /** Shows `view`: opens the window, or brings it to the front and switches to that page. */
  open(view: ManualView): Promise<void> {
    this.view = view;
    if (this.window && !this.window.isDestroyed()) {
      if (this.window.isMinimized()) this.window.restore();
      this.window.focus();
      this.window.webContents.send(IpcEvent.ManualShow, view);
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
      minWidth: 560,
      minHeight: 420,
      show: false,
      title: 'CV Builder',
      backgroundColor: nativeTheme.shouldUseDarkColors ? '#111114' : '#f7f7f8',
      autoHideMenuBar: true,
      webPreferences: secureWebPreferences(join(__dirname, '../preload/manual.js')),
    });
    this.window = window;
    // No application menu here: its accelerators (Ctrl+Z…) act on the CV in the main window (found in review).
    window.removeMenu();
    assignWindowRole(window.webContents, 'manual');
    openManualLinksInBrowser(window.webContents);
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
      if (this.window === window) this.window = null;
    });
    const url = this.devServerUrl ?? `${APP_ORIGIN}/index.html`;
    await window.loadURL(`${url}#manual`);
  }

  /** What the window asks for when it loads. */
  current(): ManualView | null {
    return this.view;
  }

  syncBackground(): void {
    this.window?.setBackgroundColor(nativeTheme.shouldUseDarkColors ? '#111114' : '#f7f7f8');
  }

  close(): void {
    if (this.window && !this.window.isDestroyed()) this.window.close();
  }
}
