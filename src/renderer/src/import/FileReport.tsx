import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { problemPath, problemPlace, type InFile } from './problem-text';

export interface FileReportItem extends InFile {
  code: string;
  text: string;
}

interface Props {
  title: string;
  items: readonly FileReportItem[];
  /** Under the list: how many more there are, what to do. */
  notes: readonly string[];
  /** The whole report as text, for the clipboard. */
  report: string;
  /** Another file gives another one, so the button forgets that the last was copied. */
  about: object;
  testId: 'import-problems' | 'left-out';
}

const ITEM_ID = { 'import-problems': 'import-problem', 'left-out': 'left-out-item' } as const;

/** What there is to say about a file, item by item: where it is, what it is, and the line itself. */
export function FileReport({ title, items, notes, report, about, testId }: Props) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState<object | null>(null);
  return (
    <div className="import-problems" data-testid={testId}>
      <p className="import-problems__title">{title}</p>
      <ol className="import-problems__list">
        {items.map((item, i) => {
          const place = problemPlace(t, item);
          const path = problemPath(t, item);
          return (
            <li key={i} data-testid={ITEM_ID[testId]} data-code={item.code}>
              {(place !== null || path !== '') && (
                <span className="import-problems__place">
                  {place !== null && <strong>{place}</strong>}
                  {path !== '' && <span>{path}</span>}
                </span>
              )}
              <span>{item.text}</span>
              {item.excerpt !== undefined && <code>{item.excerpt}</code>}
            </li>
          );
        })}
      </ol>
      {notes.map((note) => (
        <p key={note}>{note}</p>
      ))}
      <div className="button-row">
        <button
          type="button"
          className="button button--small"
          data-testid={`${testId}-copy`}
          onClick={() => {
            void window.cvApi.copyText(report).then(({ ok }) => {
              setCopied(ok ? about : null);
            });
          }}
        >
          {t('importProblem.copy')}
        </button>
        <span className="muted" role="status">
          {copied === about ? t('importProblem.copied') : ''}
        </span>
      </div>
    </div>
  );
}
