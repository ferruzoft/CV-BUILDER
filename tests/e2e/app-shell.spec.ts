import { expect, test } from '@playwright/test';
import { launchWithFixtureProject, type LaunchedApp } from './helpers/launch';

let ctx: LaunchedApp;

test.beforeAll(async () => {
  ctx = await launchWithFixtureProject();
});

test.afterAll(async () => {
  await ctx.dispose();
});

test('opens the main window from the app:// origin', async () => {
  expect(await ctx.window.title()).toBe('CV Builder');
  expect(ctx.window.url()).toBe('app://cv-builder/index.html');
  await expect(ctx.window.getByTestId('nav-editor')).toBeVisible();
});

test('renderer has no Node.js access and only the typed bridge', async () => {
  const globals = await ctx.window.evaluate(() => {
    const w = window as unknown as Record<string, unknown>;
    return {
      require: typeof w.require,
      process: typeof w.process,
      module: typeof w.module,
      cvApi: typeof w.cvApi,
      cvApiKeys: Object.keys(w.cvApi as object).sort(),
    };
  });
  expect(globals).toEqual({
    require: 'undefined',
    process: 'undefined',
    module: 'undefined',
    cvApi: 'object',
    cvApiKeys: [
      'addFont',
      'addIcon',
      'cancelExportBatch',
      'copyText',
      'createBackup',
      'createEmptyProject',
      'deleteFont',
      'deleteIcon',
      'deleteTheme',
      'exportBatch',
      'exportCv',
      'exportProjectZip',
      'exportTheme',
      'getAppInfo',
      'getLegal',
      'getPreferences',
      'importProject',
      'importProjectZip',
      'importTheme',
      'listBackups',
      'listThemes',
      'loadProject',
      'onAppCommand',
      'onExportProgress',
      'onFlushRequest',
      'onHistoryCommand',
      'onPreviewWindowState',
      'openManual',
      'openPreviewWindow',
      'openThemesFolder',
      'publishPreviewWindow',
      'renderPreview',
      'restoreBackup',
      'revealDataFolder',
      'revealExport',
      'saveProject',
      'saveStarterKit',
      'saveTheme',
      'setPreferences',
      'takeVersionChange',
      'updateIcon',
    ],
  });
});

test('web preferences are hardened', async () => {
  const prefs = await ctx.app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows().find((w) => w.isVisible());
    if (!win) throw new Error('no window');
    // Internal (untyped) Electron API that reports the effective preferences of a WebContents.
    const contents = win.webContents as unknown as {
      getLastWebPreferences?: () => Record<string, unknown> | null;
    };
    if (typeof contents.getLastWebPreferences !== 'function') throw new Error('API unavailable');
    const p = contents.getLastWebPreferences();
    return {
      contextIsolation: p?.contextIsolation,
      sandbox: p?.sandbox,
      nodeIntegration: p?.nodeIntegration,
      webSecurity: p?.webSecurity,
      webviewTag: p?.webviewTag,
    };
  });
  expect(prefs).toEqual({
    contextIsolation: true,
    sandbox: true,
    nodeIntegration: false,
    webSecurity: true,
    webviewTag: false,
  });
  // What the preferences ask for is worth nothing when the whole app was started without a sandbox.
  expect(await ctx.app.evaluate(({ app }) => app.commandLine.hasSwitch('no-sandbox'))).toBe(false);
});

test('a strict CSP is enforced (inline scripts are blocked)', async () => {
  const ran = await ctx.window.evaluate(() => {
    const flag = '__inlineRan';
    const script = document.createElement('script');
    script.textContent = `window.${flag} = true;`;
    document.body.appendChild(script);
    script.remove();
    return (window as unknown as Record<string, unknown>)[flag] === true;
  });
  expect(ran).toBe(false);
});

test('remote network requests are cancelled', async () => {
  const result = await ctx.window.evaluate(async () => {
    try {
      await fetch('https://example.com/');
      return 'loaded';
    } catch {
      return 'blocked';
    }
  });
  expect(result).toBe('blocked');
});

test('IPC rejects invalid payloads and disallowed URLs', async () => {
  const outcome = await ctx.window.evaluate(async () => {
    const api = window.cvApi;
    // Opening links is the manual window's job alone (SA-20261223-13).
    const noOpenExternal = !('openExternal' in api);
    let invalidPayload = 'accepted';
    try {
      // Bypass the TS signature on purpose to simulate a compromised renderer.
      await (api.setPreferences as unknown as (u: unknown) => Promise<unknown>)({ notAPreference: true });
    } catch {
      invalidPayload = 'rejected';
    }
    // A batch whose job smuggles a directory into the file name, or an empty batch: both rejected by
    // the contract (jobs need a valid document and variant; at least one job).
    const batch = (r: unknown) =>
      (api as unknown as { exportBatch: (x: unknown) => Promise<unknown> }).exportBatch(r);
    const rejected = async (request: unknown) => {
      try {
        await batch(request);
        return 'accepted';
      } catch {
        return 'rejected';
      }
    };
    const emptyBatch = await rejected({ document: {}, jobs: [] });
    const badVariant = await rejected({
      document: {},
      jobs: [{ variant: { id: '../x' }, format: 'pdf', fileName: 'a' }],
    });
    const cancelWhenIdle = (await api.cancelExportBatch()).ok;
    // Preferences: unknown values, unknown keys and an empty change are refused.
    const setPrefs = (r: unknown) =>
      (api as unknown as { setPreferences: (x: unknown) => Promise<unknown> }).setPreferences(r);
    const prefsRejected = async (request: unknown) => {
      try {
        await setPrefs(request);
        return 'accepted';
      } catch {
        return 'rejected';
      }
    };
    const badPrefs = [
      await prefsRejected({ appearance: 'purple' }),
      await prefsRejected({ language: 'fr' }),
      await prefsRejected({ appearance: 'dark', path: 'C:/x' }),
      await prefsRejected({}),
    ];
    return {
      noOpenExternal,
      invalidPayload,
      emptyBatch,
      badVariant,
      cancelWhenIdle,
      badPrefs,
    };
  });
  expect(outcome).toEqual({
    noOpenExternal: true,
    invalidPayload: 'rejected',
    emptyBatch: 'rejected',
    badVariant: 'rejected',
    cancelWhenIdle: false,
    badPrefs: ['rejected', 'rejected', 'rejected', 'rejected'],
  });
});

test('settings → about shows the MIT licence and the shipped third-party notices', async () => {
  const { window } = ctx;
  await window.getByTestId('nav-settings').click();
  await expect(window.getByTestId('app-license')).toContainText('MIT');
  await window.getByTestId('about-legal').locator('summary').click();
  const text = window.getByTestId('legal-text');
  // Both files arrive: the app's own licence and the notices (one bundled library and one font as samples).
  // Only the app's own LICENSE says this ("MIT License" alone also appears in many package licences).
  await expect(text).toContainText('Copyright (c) 2026 CV Builder contributors');
  await expect(text).toContainText('Third-party notices');
  await expect(text).toContainText('react-dom');
  await expect(text).toContainText('SIL Open Font License');
});

test('settings shows runtime versions and switches UI language', async () => {
  const { window } = ctx;
  await window.getByTestId('nav-settings').click();
  await expect(window.getByTestId('app-version')).toBeVisible();

  await window.getByTestId('ui-language').selectOption('en');
  await expect(window.getByTestId('nav-settings')).toHaveText('Settings');
  expect(await window.evaluate(() => document.documentElement.lang)).toBe('en');

  await window.getByTestId('ui-language').selectOption('pt');
  await expect(window.getByTestId('nav-settings')).toHaveText('Configurações');

  await window.getByTestId('ui-language').selectOption('es');
  await expect(window.getByTestId('nav-settings')).toHaveText('Ajustes');
});

test('Electron reports no security warnings', async () => {
  // A packaged app never logs Electron's security checklist (checked: it stays silent with webSecurity off),
  // so there this would pass without checking anything. It uses the same webPreferences and CSP.
  test.skip(
    (process.env.CV_BUILDER_E2E_EXECUTABLE ?? '') !== '',
    'Electron logs security warnings only for an unpackaged app.',
  );
  // Turn the checklist on in main (the sandboxed renderer takes its environment from there) and reload so
  // the listener sees a whole page load.
  const messages: string[] = [];
  ctx.window.on('console', (m) => messages.push(m.text()));
  await ctx.app.evaluate(() => {
    process.env.ELECTRON_ENABLE_SECURITY_WARNINGS = 'true';
  });
  await ctx.window.reload();
  await expect(ctx.window.getByTestId('nav-editor').or(ctx.window.getByTestId('welcome'))).toBeVisible();
  await ctx.window.waitForTimeout(1500);
  expect(messages.filter((m) => /Electron Security Warning/i.test(m))).toEqual([]);
});
