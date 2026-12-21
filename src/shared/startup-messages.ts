/**
 * What CV Builder tells the person when this computer cannot run it properly (backlog item 19, ADR 0028), in
 * Spanish, Portuguese or English. Dependency-free: main shows these before any window opens.
 */

export type MessageLanguage = 'es' | 'pt' | 'en';

/** Spanish or Portuguese when the first language is one of those, English otherwise (D23). */
export function messageLanguage(candidates: readonly (string | null | undefined)[]): MessageLanguage {
  const first = candidates.find((c): c is string => typeof c === 'string' && c.trim() !== '');
  const base = first?.trim().toLowerCase().split(/[-_]/)[0];
  return base === 'es' || base === 'pt' ? base : 'en';
}

export type StartupProblemId = 'dataFolder' | 'diskSpace' | 'appFiles';
/** `process.platform`: 'win32', 'darwin', 'linux'… */
export type PlatformName = string;

interface Texts {
  title: string;
  message: string;
  steps: string[];
}

/** Official help pages (checked 2026-12-21). */
export const HELP_LINKS = {
  controlledFolders:
    'https://support.microsoft.com/windows/allow-an-app-to-access-controlled-folders-b5b6627a-b008-2ca2-7931-7e51e912b034',
  windowsSpace:
    'https://support.microsoft.com/windows/free-up-drive-space-in-windows-85529ccb-c365-490d-b548-831022bc9b32',
  macSpace: 'https://support.apple.com/102624',
} as const;

const TEXTS: Record<MessageLanguage, Record<StartupProblemId, Texts>> = {
  en: {
    dataFolder: {
      title: 'CV Builder cannot save your work',
      message: 'The app cannot write to its data folder, so nothing you type would be kept.',
      steps: [
        'Check that the disk is connected and has free space.',
        'Check that your user can write to that folder (it is in your user profile, so it normally can).',
        'On Windows, if Windows Security blocks apps from protected folders ("Controlled folder access"), allow CV Builder there.',
      ],
    },
    diskSpace: {
      title: 'Little free space on the disk',
      message:
        'CV Builder needs some free space (about 100 MB) to save your CV, its automatic backups and your exports.',
      steps: ['Free some space, then open the app again. You can continue now, but saving may fail.'],
    },
    appFiles: {
      title: 'The installation of CV Builder is damaged',
      message: 'Some of the files the app needs are missing.',
      steps: ['Uninstall CV Builder and install it again. Your CV is kept: uninstalling does not delete it.'],
    },
  },
  es: {
    dataFolder: {
      title: 'CV Builder no puede guardar tu trabajo',
      message:
        'La app no puede escribir en su carpeta de datos, así que no se conservaría nada de lo que escribas.',
      steps: [
        'Revisa que el disco esté conectado y tenga espacio libre.',
        'Revisa que tu usuario pueda escribir en esa carpeta (está en tu perfil de usuario, así que normalmente puede).',
        'En Windows, si Seguridad de Windows bloquea las apps en carpetas protegidas ("Acceso controlado a carpetas"), permite ahí CV Builder.',
      ],
    },
    diskSpace: {
      title: 'Queda poco espacio en el disco',
      message:
        'CV Builder necesita algo de espacio libre (unos 100 MB) para guardar tu CV, sus copias de seguridad automáticas y tus exportaciones.',
      steps: ['Libera espacio y vuelve a abrir la app. Puedes continuar ahora, pero guardar podría fallar.'],
    },
    appFiles: {
      title: 'La instalación de CV Builder está dañada',
      message: 'Faltan algunos archivos que la app necesita.',
      steps: ['Desinstala CV Builder y vuelve a instalarlo. Tu CV se conserva: desinstalar no lo borra.'],
    },
  },
  pt: {
    dataFolder: {
      title: 'O CV Builder não consegue salvar o seu trabalho',
      message:
        'O aplicativo não consegue gravar na pasta de dados, então nada do que você digitar seria guardado.',
      steps: [
        'Confira se o disco está conectado e tem espaço livre.',
        'Confira se o seu usuário pode gravar nessa pasta (ela fica no seu perfil de usuário, então normalmente pode).',
        'No Windows, se a Segurança do Windows bloqueia aplicativos em pastas protegidas ("Acesso controlado a pastas"), permita o CV Builder ali.',
      ],
    },
    diskSpace: {
      title: 'Pouco espaço livre no disco',
      message:
        'O CV Builder precisa de algum espaço livre (cerca de 100 MB) para salvar seu currículo, os backups automáticos e as exportações.',
      steps: [
        'Libere espaço e abra o aplicativo de novo. Você pode continuar agora, mas salvar pode falhar.',
      ],
    },
    appFiles: {
      title: 'A instalação do CV Builder está danificada',
      message: 'Faltam alguns arquivos de que o aplicativo precisa.',
      steps: ['Desinstale o CV Builder e instale de novo. Seu currículo é mantido: desinstalar não o apaga.'],
    },
  },
};

const BUTTONS: Record<MessageLanguage, { quit: string; continue: string; help: string; detail: string }> = {
  en: { quit: 'Quit', continue: 'Continue', help: 'Open the help page', detail: 'Details' },
  es: { quit: 'Salir', continue: 'Continuar', help: 'Abrir la página de ayuda', detail: 'Detalles' },
  pt: { quit: 'Sair', continue: 'Continuar', help: 'Abrir a página de ajuda', detail: 'Detalhes' },
};

export interface StartupDialog {
  title: string;
  message: string;
  /** Steps, numbered, then the technical detail. */
  detail: string;
  /** Official page for this problem on this platform, if there is one. */
  helpUrl: string | null;
  buttons: { quit: string; continue: string | null; help: string | null };
}

/** The dialog for one problem, in `language`, for `platform`. Fatal problems offer no "Continue". */
export function startupDialog(
  id: StartupProblemId,
  fatal: boolean,
  technicalDetail: string,
  language: MessageLanguage,
  platform: PlatformName,
): StartupDialog {
  const t = TEXTS[language][id];
  const b = BUTTONS[language];
  const helpUrl =
    id === 'diskSpace'
      ? platform === 'win32'
        ? HELP_LINKS.windowsSpace
        : platform === 'darwin'
          ? HELP_LINKS.macSpace
          : null
      : id === 'dataFolder' && platform === 'win32'
        ? HELP_LINKS.controlledFolders
        : null;
  // The Windows-only step is left out elsewhere.
  const steps = t.steps.filter((_step, i) => !(id === 'dataFolder' && i === 2 && platform !== 'win32'));
  return {
    title: t.title,
    message: t.message,
    detail: `${steps.map((s, i) => `${String(i + 1)}. ${s}`).join('\n')}\n\n${b.detail}: ${technicalDetail}`,
    helpUrl,
    buttons: { quit: b.quit, continue: fatal ? null : b.continue, help: helpUrl ? b.help : null },
  };
}
