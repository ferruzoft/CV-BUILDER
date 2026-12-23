/**
 * Text of an error that may reach the interface: the message with every absolute path reduced to its last name
 * (SA-20261223-09). A path tells the person nothing they need, and a screenshot of the error would show their user
 * name and folders. Pure (no Electron) so it can be unit-tested.
 */

/** The last name of a path, whichever separator it uses (`C:\Users\x\cv.json` → `cv.json`). */
function lastName(path: string): string {
  const parts = path.split(/[\\/]+/).filter((part) => part !== '');
  return parts[parts.length - 1] ?? path;
}

/** A quoted absolute path: `'C:\…'`, `"\\server\…"`, `'/home/…'`. */
const QUOTED_PATH = /(['"`])((?:[A-Za-z]:[\\/]|\\\\|\/)[^'"`\n]*)\1/g;
/**
 * An unquoted Windows or UNC path, up to the end of the line or a quote: folder names may hold spaces, so what follows
 * the path's last separator is kept and everything before it goes (`C:\Users\Jo Ann\cv.json now` → `cv.json now`).
 */
const BARE_WINDOWS_PATH = /(?:\b[A-Za-z]:[\\/]|\\\\)[^'"`<>|\n]*/g;
/** An unquoted POSIX path of two or more levels, after a space or at the start. */
const BARE_POSIX_PATH = /(^|[\s(])\/(?:[^\s/'"`]+\/)+[^\s/'"`)]*/g;

export function withoutPaths(message: string): string {
  return message
    .replace(QUOTED_PATH, (_match, quote: string, path: string) => `${quote}${lastName(path)}${quote}`)
    .replace(BARE_WINDOWS_PATH, (path) => lastName(path))
    .replace(BARE_POSIX_PATH, (path, before: string) => `${before}${lastName(path)}`);
}

/** What to show of a caught error: its message, without absolute paths. */
export function describeError(error: unknown): string {
  return withoutPaths(error instanceof Error ? error.message : String(error));
}
