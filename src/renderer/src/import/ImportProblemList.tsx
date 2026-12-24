import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  failureText,
  problemPath,
  problemPlace,
  problemText,
  reportText,
  type ImportFailure,
} from './problem-text';

/** What to fix in a file that could not be read: where it is, what is wrong, and the line itself. */
export function ImportProblemList({ failure, title }: { failure: ImportFailure; title?: string }) {
  const { t } = useTranslation();
  /** The one copied, so the next refused file does not say that it is on the clipboard. */
  const [copied, setCopied] = useState<ImportFailure | null>(null);
  const { problems, problemCount } = failure;
  if (problems.length === 0) return null;
  const rest = problemCount - problems.length;
  return (
    <div className="import-problems" data-testid="import-problems">
      <p className="import-problems__title">{t('importProblem.title')}</p>
      <ol className="import-problems__list">
        {problems.map((problem, i) => {
          const place = problemPlace(t, problem);
          const path = problemPath(t, problem);
          return (
            <li key={i} data-testid="import-problem" data-code={problem.code}>
              {(place !== null || path !== '') && (
                <span className="import-problems__place">
                  {place !== null && <strong>{place}</strong>}
                  {path !== '' && <span>{path}</span>}
                </span>
              )}
              <span>{problemText(t, problem)}</span>
              {problem.excerpt !== undefined && <code>{problem.excerpt}</code>}
            </li>
          );
        })}
      </ol>
      {rest > 0 && <p>{t('importProblem.more', { count: rest })}</p>}
      {failure.reason === 'corrupt' && <p>{t('importProblem.oneAtATime')}</p>}
      <div className="button-row">
        <button
          type="button"
          className="button button--small"
          data-testid="import-problems-copy"
          onClick={() => {
            void window.cvApi
              .copyText(reportText(t, title ?? failureText(t, failure), failure))
              .then(({ ok }) => {
                setCopied(ok ? failure : null);
              });
          }}
        >
          {t('importProblem.copy')}
        </button>
        <span className="muted" role="status">
          {copied === failure ? t('importProblem.copied') : ''}
        </span>
      </div>
    </div>
  );
}
