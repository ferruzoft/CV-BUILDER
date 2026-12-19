import { BrowserWindow, type MenuItemConstructorOptions } from 'electron';
import { IpcEvent } from '@shared/ipc-channels';

/**
 * Minimal native menu. On macOS the first menu is the application menu, and the
 * Edit menu is required for Cmd+C / Cmd+V to work.
 *
 * Undo/Redo are the APP's history (the editor keeps the documents), not Chromium's text-field undo, which
 * knows nothing about the CV: the menu sends them to the focused window.
 */
function sendHistory(command: 'undo' | 'redo'): void {
  const window = BrowserWindow.getFocusedWindow();
  if (window && !window.isDestroyed()) window.webContents.send(IpcEvent.HistoryCommand, command);
}

export function buildApplicationMenuTemplate(isDev: boolean): MenuItemConstructorOptions[] {
  const isMac = process.platform === 'darwin';
  const template: MenuItemConstructorOptions[] = [
    ...(isMac ? [{ role: 'appMenu' as const }] : []),
    { role: 'fileMenu' },
    {
      label: 'Edit',
      submenu: [
        {
          id: 'app-undo',
          label: 'Undo',
          accelerator: 'CmdOrCtrl+Z',
          click: () => {
            sendHistory('undo');
          },
        },
        {
          id: 'app-redo',
          label: 'Redo',
          accelerator: isMac ? 'Shift+Cmd+Z' : 'Ctrl+Y',
          click: () => {
            sendHistory('redo');
          },
        },
        {
          // The other usual redo shortcut, hidden so it does not show twice.
          label: 'Redo',
          accelerator: isMac ? 'Cmd+Y' : 'Ctrl+Shift+Z',
          visible: false,
          acceleratorWorksWhenHidden: true,
          click: () => {
            sendHistory('redo');
          },
        },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        ...(isDev
          ? ([
              { role: 'reload' },
              { role: 'forceReload' },
              { role: 'toggleDevTools' },
              { type: 'separator' },
            ] as const)
          : []),
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    { role: 'windowMenu' },
  ];
  return template;
}
