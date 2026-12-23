/**
 * Shows the startup problems (ADR 0028) before any window opens, in the app's language if the person chose one,
 * else the operating system's (Spanish, Portuguese, otherwise English). Returns whether the app may start.
 * E2E: CV_BUILDER_E2E_DIALOG_LOG names a file that receives each dialog as a JSON line instead of showing it
 * (fatal ones answer "Quit", warnings "Continue").
 */
import { appendFile } from 'node:fs/promises';
import { dialog } from 'electron';
import { startupDialog, type MessageLanguage } from '@shared/startup-messages';
import { openExternalSafely } from '../security';
import type { StartupProblem } from './startup-check';
import { testHook } from '../test-hooks';

export async function reportStartupProblems(
  problems: readonly StartupProblem[],
  language: MessageLanguage,
): Promise<boolean> {
  const log = testHook('CV_BUILDER_E2E_DIALOG_LOG');
  for (const problem of problems) {
    const d = startupDialog(problem.id, problem.fatal, problem.detail, language, process.platform);
    if (log !== undefined && log !== '') {
      await appendFile(log, `${JSON.stringify({ id: problem.id, fatal: problem.fatal, language, ...d })}\n`);
      if (problem.fatal) return false;
      continue;
    }
    // Buttons: [Continue?] [Open the help page?] [Quit]. Escape quits after a fatal problem and continues after a
    // warning (closing a warning must not close the app).
    const buttons = [d.buttons.continue, d.buttons.help, d.buttons.quit].filter(
      (b): b is string => b !== null,
    );
    for (;;) {
      const { response } = await dialog.showMessageBox({
        type: problem.fatal ? 'error' : 'warning',
        title: 'CV Builder',
        message: d.title,
        detail: `${d.message}\n\n${d.detail}`,
        buttons,
        cancelId: problem.fatal ? buttons.length - 1 : 0,
        defaultId: 0,
        noLink: true,
      });
      const chosen = buttons[response];
      if (chosen === d.buttons.help && d.helpUrl !== null) {
        // No browser available must not leave a hidden process holding the single-instance lock.
        await openExternalSafely(d.helpUrl).catch(() => false);
        continue; // ask again: helping is not deciding
      }
      if (chosen === d.buttons.quit) return false;
      break; // Continue
    }
  }
  return true;
}
