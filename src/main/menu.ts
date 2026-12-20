import { BrowserWindow, type MenuItemConstructorOptions } from 'electron';
import { IpcEvent } from '@shared/ipc-channels';
import type { AppCommand, UiLanguage } from '@shared/preferences';

/**
 * Native menu, in the interface language (ADR 0019; main rebuilds it when the language changes). On macOS
 * the first menu is the application menu, and the Edit menu is required for Cmd+C / Cmd+V to work.
 *
 * Undo/Redo are the APP's history (the editor keeps the documents), not Chromium's text-field undo, which
 * knows nothing about the CV: the menu sends them to the focused window, like File → Home and Help → Tutorial.
 */
export const MENU_LABELS = {
  en: {
    file: 'File',
    home: 'Home',
    quit: 'Exit',
    close: 'Close Window',
    edit: 'Edit',
    undo: 'Undo',
    redo: 'Redo',
    cut: 'Cut',
    copy: 'Copy',
    paste: 'Paste',
    selectAll: 'Select All',
    view: 'View',
    reload: 'Reload',
    forceReload: 'Force Reload',
    devTools: 'Developer Tools',
    resetZoom: 'Actual Size',
    zoomIn: 'Zoom In',
    zoomOut: 'Zoom Out',
    fullScreen: 'Full Screen',
    window: 'Window',
    minimize: 'Minimize',
    help: 'Help',
    tutorial: 'Tutorial',
  },
  es: {
    file: 'Archivo',
    home: 'Inicio',
    quit: 'Salir',
    close: 'Cerrar ventana',
    edit: 'Edición',
    undo: 'Deshacer',
    redo: 'Rehacer',
    cut: 'Cortar',
    copy: 'Copiar',
    paste: 'Pegar',
    selectAll: 'Seleccionar todo',
    view: 'Ver',
    reload: 'Recargar',
    forceReload: 'Forzar recarga',
    devTools: 'Herramientas de desarrollo',
    resetZoom: 'Tamaño real',
    zoomIn: 'Acercar',
    zoomOut: 'Alejar',
    fullScreen: 'Pantalla completa',
    window: 'Ventana',
    minimize: 'Minimizar',
    help: 'Ayuda',
    tutorial: 'Tutorial',
  },
  pt: {
    file: 'Arquivo',
    home: 'Início',
    quit: 'Sair',
    close: 'Fechar janela',
    edit: 'Editar',
    undo: 'Desfazer',
    redo: 'Refazer',
    cut: 'Recortar',
    copy: 'Copiar',
    paste: 'Colar',
    selectAll: 'Selecionar tudo',
    view: 'Exibir',
    reload: 'Recarregar',
    forceReload: 'Forçar recarregamento',
    devTools: 'Ferramentas do desenvolvedor',
    resetZoom: 'Tamanho real',
    zoomIn: 'Ampliar',
    zoomOut: 'Reduzir',
    fullScreen: 'Tela cheia',
    window: 'Janela',
    minimize: 'Minimizar',
    help: 'Ajuda',
    tutorial: 'Tutorial',
  },
} as const satisfies Record<UiLanguage, Record<string, string>>;

function send(channel: string, command: string): void {
  const window = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows().find((w) => w.isVisible());
  if (window && !window.isDestroyed()) window.webContents.send(channel, command);
}

const sendHistory = (command: 'undo' | 'redo') => {
  send(IpcEvent.HistoryCommand, command);
};
const sendCommand = (command: AppCommand) => {
  send(IpcEvent.AppCommand, command);
};

export function buildApplicationMenuTemplate(
  isDev: boolean,
  language: UiLanguage,
): MenuItemConstructorOptions[] {
  const isMac = process.platform === 'darwin';
  const l = MENU_LABELS[language];
  const template: MenuItemConstructorOptions[] = [
    ...(isMac ? [{ role: 'appMenu' as const }] : []),
    {
      label: l.file,
      submenu: [
        {
          id: 'app-home',
          label: l.home,
          accelerator: 'CmdOrCtrl+Shift+H',
          click: () => {
            sendCommand('home');
          },
        },
        { type: 'separator' },
        isMac ? { role: 'close', label: l.close } : { role: 'quit', label: l.quit },
      ],
    },
    {
      label: l.edit,
      submenu: [
        {
          id: 'app-undo',
          label: l.undo,
          accelerator: 'CmdOrCtrl+Z',
          click: () => {
            sendHistory('undo');
          },
        },
        {
          id: 'app-redo',
          label: l.redo,
          accelerator: isMac ? 'Shift+Cmd+Z' : 'Ctrl+Y',
          click: () => {
            sendHistory('redo');
          },
        },
        {
          // The other usual redo shortcut, hidden so it does not show twice.
          label: l.redo,
          accelerator: isMac ? 'Cmd+Y' : 'Ctrl+Shift+Z',
          visible: false,
          acceleratorWorksWhenHidden: true,
          click: () => {
            sendHistory('redo');
          },
        },
        { type: 'separator' },
        { role: 'cut', label: l.cut },
        { role: 'copy', label: l.copy },
        { role: 'paste', label: l.paste },
        { role: 'selectAll', label: l.selectAll },
      ],
    },
    {
      label: l.view,
      submenu: [
        ...(isDev
          ? ([
              { role: 'reload', label: l.reload },
              { role: 'forceReload', label: l.forceReload },
              { role: 'toggleDevTools', label: l.devTools },
              { type: 'separator' },
            ] as const)
          : []),
        { role: 'resetZoom', label: l.resetZoom },
        { role: 'zoomIn', label: l.zoomIn },
        { role: 'zoomOut', label: l.zoomOut },
        { type: 'separator' },
        { role: 'togglefullscreen', label: l.fullScreen },
      ],
    },
    {
      label: l.window,
      role: 'window',
      submenu: [
        { role: 'minimize', label: l.minimize },
        ...(isMac ? [] : [{ role: 'close' as const, label: l.close }]),
      ],
    },
    {
      label: l.help,
      role: 'help',
      submenu: [
        {
          id: 'app-tutorial',
          label: l.tutorial,
          click: () => {
            sendCommand('tutorial');
          },
        },
      ],
    },
  ];
  return template;
}
