/** What the window says about an imported file, accepted or not (ADR 0040, 0042), in the interface language. */
import type { TFunction } from 'i18next';
import type { CvApi } from '@shared/api';

type ImportResult = Awaited<ReturnType<CvApi['importProject']>>;
type FailedImport = Extract<ImportResult, { status: 'error' }>;
type ImportProblem = FailedImport['problems'][number];

/** A failed import, zip import, restore or load, as main reports it. */
export type ImportFailure = Omit<FailedImport, 'status'>;

/** What an imported file had that is not in the CV. */
export type LeftOut = Extract<ImportResult, { status: 'imported' }>['leftOut'];

/** Something with a place in the file. */
export type InFile = Pick<ImportProblem, 'where' | 'line' | 'column' | 'excerpt'>;

/** The sentence that says what happened. Without a list of problems, the technical detail is all there is. */
export function failureText(t: TFunction, failure: ImportFailure): string {
  const text = t(`importError.${failure.reason}`);
  return failure.reason === 'invalid' && failure.problems.length === 0
    ? t('importError.invalidWith', { message: failure.message })
    : text;
}

export function problemPlace(t: TFunction, { line, column }: InFile): string | null {
  return line === undefined || column === undefined ? null : t('importProblem.place', { line, column });
}

/** `experience → item 2 (Acme) → start`: the names are the file's own, so they can be searched for. */
export function problemPath(t: TFunction, { where }: InFile): string {
  return where
    .map(({ key, name }) => {
      if (typeof key === 'string') return key;
      return name === undefined
        ? t('importProblem.item', { n: key })
        : t('importProblem.itemNamed', { n: key, name });
    })
    .join(' → ');
}

export function problemText(t: TFunction, { code, params }: ImportProblem): string {
  // A wrong kind of value: the two kinds are words to translate, not text of the file.
  const kinds = code === 'type' ? ['expected', 'found'] : [];
  const words = Object.fromEntries(
    kinds.map((name) => [name, t(`importProblem.kind.${String(params[name])}`)]),
  );
  return t(`importProblem.code.${code}`, { ...params, ...words });
}

export function leftOutText(t: TFunction, { code, params }: LeftOut['items'][number]): string {
  const text = t(`leftOut.code.${code}`, params);
  return Number(params.count) > 1 ? `${text} ${t('leftOut.times', { count: Number(params.count) })}` : text;
}

/** The whole report as plain text, to paste in a message or beside the file. */
export function reportText(
  t: TFunction,
  before: readonly string[],
  items: readonly (InFile & { text: string })[],
  after: readonly string[],
): string {
  const list = items.map((item, i) => {
    const place = [problemPlace(t, item), problemPath(t, item)].filter(Boolean).join(' · ');
    const lines = [place, item.text, item.excerpt].filter(Boolean);
    return `${String(i + 1)}. ${lines.join('\n   ')}`;
  });
  return [...before, ...list, ...after].join('\n\n');
}
