/**
 * The `CV_BUILDER_E2E_*` environment variables let tests and the manual's capture scripts skip native dialogs, pick
 * files and force settings. A release build (`electron-vite build --mode release`, used by `npm run dist:*`) ignores
 * them all: an installed app has no reason to let its environment choose files for it (SA-20261223-10, ADR 0035).
 * `CV_BUILDER_USER_DATA` is not one of them: it only moves the whole profile, like a browser's profile switch.
 */

/** Replaced by the build (`define` in electron.vite.config.ts); absent under Vitest, where hooks stay on. */
declare const __CV_TEST_HOOKS__: boolean | undefined;

export type TestHookName = `CV_BUILDER_E2E_${string}`;

/** Reads hooks from `env` only when `enabled`. Exported for tests; the app uses {@link testHook}. */
export function createTestHooks(
  enabled: boolean,
  env: NodeJS.ProcessEnv,
): (name: TestHookName) => string | undefined {
  return enabled ? (name) => env[name] : () => undefined;
}

/** True in development and test builds, false in release builds. */
export const TEST_HOOKS_ENABLED: boolean = typeof __CV_TEST_HOOKS__ === 'boolean' ? __CV_TEST_HOOKS__ : true;

/** The value of a test hook variable, or undefined in a release build. */
export const testHook = createTestHooks(TEST_HOOKS_ENABLED, process.env);
