/** Returns a copy of `record` without `key` (immutable; avoids `delete` on computed keys). */
export function omitKey<T>(record: Readonly<Record<string, T>>, key: string): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));
}
