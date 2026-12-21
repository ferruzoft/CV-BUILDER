import { useEffect, useId, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { Readiness, ReadinessCriterion } from '@core/readiness/score';
import { useActiveVariant } from '../store/variants';
import { applyFix } from './fix';
import { useMilestones } from './milestones';
import { useReadiness } from './useReadiness';

const RADIUS = 15.9155; // circumference 100, so the dash length is the percentage

function Ring({ percent, size }: { percent: number; size: number }) {
  return (
    <svg className="readiness__ring" width={size} height={size} viewBox="0 0 36 36" aria-hidden="true">
      <circle className="readiness__track" cx="18" cy="18" r={RADIUS} />
      <circle
        className={`readiness__value${percent === 100 ? ' readiness__value--done' : ''}`}
        cx="18"
        cy="18"
        r={RADIUS}
        strokeDasharray={`${String(percent)} ${String(100 - percent)}`}
        strokeDashoffset="25"
      />
    </svg>
  );
}

/** "How to get it" (or why it does not count) for one criterion, with its values. */
function useCriterionText() {
  const { t } = useTranslation();
  return (c: ReadinessCriterion) =>
    // Reasons shared by every criterion ("done.", "not checked yet.") come from readiness.reason.
    t([`readiness.criteria.${c.id}.${c.reason}`, `readiness.reason.${c.reason}`], {
      count: c.count ?? 0,
      list: (c.details ?? []).join(', '),
      max: c.details?.[0] ?? '',
    });
}

function Row({ c, onFix, testId }: { c: ReadinessCriterion; onFix?: () => void; testId: string }) {
  const { t } = useTranslation();
  const text = useCriterionText();
  const id = useId();
  return (
    <li className={`readiness-item readiness-item--${c.status}`} data-testid={testId} data-criterion={c.id}>
      <span className="readiness-item__text" id={id}>
        <strong>{t(`readiness.criteria.${c.id}.name`)}</strong>
        {/* Done needs no explanation, except the length, which says how long the CV is. */}
        {(c.status !== 'done' || c.count !== undefined) && <> — {text(c)}</>}
      </span>
      {c.status === 'todo' && (
        <span className="readiness-item__gain" data-testid={`${testId}-gain`}>
          {t('readiness.gain', { value: c.gain })}
        </span>
      )}
      {onFix && c.fix && (
        // The row's text names the criterion, so "Open it" is not one of many identical buttons.
        <button
          type="button"
          className="button button--small"
          data-testid={`${testId}-fix`}
          aria-describedby={id}
          onClick={onFix}
        >
          {t(`readiness.fix.${c.fix.kind === 'screen' ? c.fix.screen : c.fix.kind}`)}
        </button>
      )}
    </li>
  );
}

function Group({
  title,
  children,
  testId,
  chips = false,
}: {
  title: string;
  children: ReactNode;
  testId: string;
  chips?: boolean;
}) {
  return (
    <section className="readiness-group" data-testid={testId}>
      <h3>{title}</h3>
      <ul className={`readiness-list${chips ? ' readiness-list--chips' : ''}`}>{children}</ul>
    </section>
  );
}

function Checklist({ readiness, close }: { readiness: Readiness; close: () => void }) {
  const { t } = useTranslation();
  const fix = (c: ReadinessCriterion) => () => {
    close();
    if (c.fix) applyFix(c.fix);
  };
  const next = readiness.next.slice(0, 3);
  const later = readiness.next.slice(3);
  const done = readiness.criteria.filter((c) => c.status === 'done');
  const notCounted = readiness.criteria.filter((c) => c.status === 'notApplicable' || c.status === 'pending');
  return (
    <>
      {next.length > 0 ? (
        <Group title={t('readiness.next')} testId="readiness-next">
          {next.map((c) => (
            <Row key={c.id} c={c} onFix={fix(c)} testId={`readiness-next-${c.id}`} />
          ))}
        </Group>
      ) : (
        <p className="notice impact" data-testid="readiness-all-done">
          {t('readiness.allDone')}
        </p>
      )}
      {later.length > 0 && (
        <Group title={t('readiness.later')} testId="readiness-later">
          {later.map((c) => (
            <Row key={c.id} c={c} onFix={fix(c)} testId={`readiness-todo-${c.id}`} />
          ))}
        </Group>
      )}
      {done.length > 0 && (
        <Group title={t('readiness.done', { count: done.length })} testId="readiness-done" chips>
          {done.map((c) => (
            <Row key={c.id} c={c} testId={`readiness-done-${c.id}`} />
          ))}
        </Group>
      )}
      {notCounted.length > 0 && (
        <Group title={t('readiness.notCounted')} testId="readiness-not-counted">
          {notCounted.map((c) => (
            <Row key={c.id} c={c} testId={`readiness-na-${c.id}`} />
          ))}
        </Group>
      )}
    </>
  );
}

/**
 * "CV readiness 72 %" (backlog item 21, ADR 0029): a ring that opens the checklist — next steps with what each
 * adds, what is done, what does not count for this variant — and a short note the first time 50, 80 and 100 %
 * are reached. Encourages; never blocks anything.
 *
 * `compact`: the editor's toolbar. Otherwise (Home) the next step is shown under the ring as well.
 */
export function ReadinessRing({
  locale,
  compact = false,
  printIfStale = false,
}: {
  /** Defaults to the active variant's language. */
  locale?: string;
  compact?: boolean;
  printIfStale?: boolean;
}) {
  const { t } = useTranslation();
  const ids = useId();
  const active = useActiveVariant();
  const now = useReadiness(locale ?? active?.locale ?? 'en', printIfStale);
  const dialog = useRef<HTMLDialogElement>(null);
  const observe = useMilestones((s) => s.observe);
  const showing = useMilestones((s) => s.showing);
  const dismiss = useMilestones((s) => s.dismiss);
  const text = useCriterionText();

  const latest = now?.readiness;
  const fresh = now?.fresh ?? false;
  useEffect(() => {
    if (latest) observe(latest, fresh);
  }, [latest, fresh, observe]);

  if (!now || !active) return null;
  const { readiness } = now;
  const { percent } = readiness;
  const first = readiness.next[0];
  const pending = readiness.criteria.some((c) => c.status === 'pending');
  const close = () => {
    dialog.current?.close();
  };

  return (
    <div className={`readiness${compact ? ' readiness--compact' : ''}`} data-testid="readiness">
      <div className="readiness__row">
        <button
          type="button"
          className="readiness__button"
          data-testid="readiness-open"
          data-percent={percent}
          aria-haspopup="dialog"
          onClick={() => {
            dialog.current?.showModal();
          }}
        >
          <Ring percent={percent} size={compact ? 28 : 56} />
          <span className="readiness__label">
            {t('readiness.label')}{' '}
            <strong className="readiness__percent" data-testid="readiness-percent">
              {t('readiness.percent', { value: percent })}
            </strong>
          </span>
        </button>
        {percent === 100 && (
          <span className="badge badge--ok" data-testid="readiness-badge">
            {t('readiness.ready')}
          </span>
        )}
      </div>
      {!compact && first && (
        <p className="readiness__next muted" data-testid="readiness-next-step">
          {t('readiness.nextStep', {
            step: `${t(`readiness.criteria.${first.id}.name`)} — ${text(first)}`,
            value: first.gain,
          })}
        </p>
      )}
      {/* Always in the page, so screen readers announce the note when it appears inside. */}
      <div role="status" data-testid="readiness-live">
        {showing !== null && (
          <p
            className="notice impact readiness__milestone"
            data-testid="readiness-milestone"
            data-milestone={showing}
          >
            <span>{t(`readiness.milestone.m${String(showing)}`)}</span>{' '}
            <button
              type="button"
              className="button button--small"
              data-testid="readiness-milestone-close"
              onClick={dismiss}
            >
              {t('readiness.close')}
            </button>
          </p>
        )}
      </div>
      <dialog
        ref={dialog}
        className="readiness-dialog"
        aria-labelledby={`${ids}-title`}
        data-testid="readiness-dialog"
      >
        <header className="readiness-dialog__header">
          <Ring percent={percent} size={64} />
          <div>
            <h2 id={`${ids}-title`}>{t('readiness.title', { value: percent })}</h2>
            <p className="muted">
              {t('readiness.scope', { variant: active.name, locale: readiness.locale })}
              {pending && <> {t('readiness.pendingNote')}</>}
            </p>
          </div>
        </header>
        <Checklist readiness={readiness} close={close} />
        <p className="field-help">{t('readiness.honest')}</p>
        <div className="button-row">
          <button
            type="button"
            className="button--link"
            data-testid="readiness-how"
            onClick={() => void window.cvApi.openManual('02-editor').catch(() => undefined)}
          >
            {t('readiness.how')}
          </button>
          <button
            type="button"
            className="button button--primary"
            data-testid="readiness-close"
            onClick={close}
          >
            {t('readiness.close')}
          </button>
        </div>
      </dialog>
    </div>
  );
}
