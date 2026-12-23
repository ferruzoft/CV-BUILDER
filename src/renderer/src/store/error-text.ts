/**
 * What to show of an error caught in the window: Electron wraps a rejected IPC call as
 * "Error invoking remote method '<channel>': Error: <message>"; only the message is useful to the person. The IPC
 * registrar has already removed absolute paths from it (`describeError`, SA-20261223-09).
 */
export function errorText(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  return text.replace(/^Error invoking remote method '[^']*': (?:\w*Error: )?/, '');
}
