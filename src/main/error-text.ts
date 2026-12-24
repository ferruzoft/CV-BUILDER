/**
 * Text of an error that may reach the interface: the message with every absolute path reduced to its last name
 * (SA-20261223-09). A path tells the person nothing they need, and a screenshot of the error would show their user
 * name and folders. Pure (no Electron) so it can be unit-tested.
 */

/**
 * From where a Windows, UNC or quoted POSIX path starts up to its last separator. Greedy on purpose: folder names may
 * hold spaces and quotes (`C:\Users\Jo O'Example\cv.json`, SA-20261223-30), so everything before the last name goes,
 * even if the message had words between two paths.
 */
const WINDOWS_FOLDERS = /(?:\b[A-Za-z]:[\\/]|\\\\)(?:.*[\\/])?/g;
const QUOTED_POSIX_FOLDERS = /(['"`])\/(?:.*\/)?/g;
/** An unquoted POSIX path of two or more levels, after a space or at the start. */
const BARE_POSIX_PATH = /(^|[\s(])\/(?:[^\s/'"`]+\/)+/g;

export function withoutPaths(message: string): string {
  // `rename 'a' -> 'b'`: each side has its own path.
  return message
    .split(/( -> |\n)/)
    .map((part) =>
      part.replace(WINDOWS_FOLDERS, '').replace(QUOTED_POSIX_FOLDERS, '$1').replace(BARE_POSIX_PATH, '$1'),
    )
    .join('');
}

/** What to show of a caught error: its message, without absolute paths. */
export function describeError(error: unknown): string {
  return withoutPaths(error instanceof Error ? error.message : String(error));
}
