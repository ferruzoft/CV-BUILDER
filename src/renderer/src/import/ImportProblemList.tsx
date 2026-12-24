import { useTranslation } from 'react-i18next';
import { FileReport } from './FileReport';
import { failureText, problemText, reportText, type ImportFailure } from './problem-text';

/** What to fix in a file that could not be read. */
export function ImportProblemList({ failure, title }: { failure: ImportFailure; title?: string }) {
  const { t } = useTranslation();
  const { problems, problemCount, reason } = failure;
  if (problems.length === 0) return null;
  const items = problems.map((problem) => ({ ...problem, text: problemText(t, problem) }));
  const rest = problemCount - problems.length;
  const more = rest > 0 ? [t('importProblem.more', { count: rest })] : [];
  return (
    <FileReport
      title={t('importProblem.title')}
      items={items}
      notes={[...more, ...(reason === 'corrupt' ? [t('importProblem.oneAtATime')] : [])]}
      report={reportText(t, [title ?? failureText(t, failure)], items, more)}
      about={failure}
      testId="import-problems"
    />
  );
}
