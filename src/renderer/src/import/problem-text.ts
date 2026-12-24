/** What the window says about a file that could not be imported (ADR 0040), in the interface language. */
import type { TFunction } from 'i18next';
import type { CvApi } from '@shared/api';

type FailedImport = Extract<Awaited<ReturnType<CvApi['importProject']>>, { status: 'error' }>;
type ImportProblem = FailedImport['problems'][number];

/** A failed import, zip import, restore or load, as main reports it. */
export type ImportFailure = Omit<FailedImport, 'status'>;

/** The sentence that says what happened. Without a list of problems, the technical detail is all there is. */
export function failureText(t: TFunction, failure: ImportFailure): string {
  const text = t(`importError.${failure.reason}`);
  return failure.reason === 'invalid' && failure.problems.length === 0
    ? t('importError.invalidWith', { message: failure.message })
    : text;
}

export function problemPlace(t: TFunction, { line, column }: ImportProblem): string | null {
  return line === undefined || column === undefined ? null : t('importProblem.place', { line, column });
}

/** `experience → item 2 (Acme) → start`: the names are the file's own, so they can be searched for. */
export function problemPath(t: TFunction, { where }: ImportProblem): string {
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

/** The whole report as plain text, to paste in a message or beside the file. */
export function reportText(t: TFunction, title: string, { problems, problemCount }: ImportFailure): string {
  const items = problems.map((problem, i) => {
    const place = [problemPlace(t, problem), problemPath(t, problem)].filter(Boolean).join(' · ');
    const lines = [place, problemText(t, problem), problem.excerpt].filter(Boolean);
    return `${String(i + 1)}. ${lines.join('\n   ')}`;
  });
  const rest = problemCount - problems.length;
  if (rest > 0) items.push(t('importProblem.more', { count: rest }));
  return [title, ...items].join('\n\n');
}
