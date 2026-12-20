import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { readPdfFacts } from '@core/ats/pdf-facts';
import { runAtsChecks, type AtsFinding } from '@core/ats/rules';
import type { ResolvedCv } from '@core/resolver/types';
import type { ThemeManifest } from '@core/themes/manifest';
import { HelpTip } from '../help/HelpTip';

const ICON: Record<AtsFinding['severity'], string> = { ok: '✓', info: 'ℹ', warning: '⚠', error: '✗' };

/** ATS checklist: automatic rules that warn (never block) about what parsers misread. */
export function AtsPanel(props: {
  cv: ResolvedCv | null;
  theme: ThemeManifest | null;
  pdf: Uint8Array | null;
  text: string | null;
}) {
  const { t } = useTranslation();
  const [facts, setFacts] = useState<{ pageCount: number; fontsEmbedded: boolean | null } | null>(null);
  const { cv, theme, pdf, text } = props;

  useEffect(() => {
    if (!pdf) return;
    let alive = true;
    void readPdfFacts(pdf.slice())
      .then((f) => {
        if (alive) setFacts({ pageCount: f.pageCount, fontsEmbedded: f.fontsEmbedded });
      })
      .catch(() => {
        if (alive) setFacts(null);
      });
    return () => {
      alive = false;
    };
  }, [pdf]);

  if (!cv || !theme) return null;
  const findings = runAtsChecks({
    cv,
    theme,
    ...(facts ? { pdf: { ...facts, ...(text !== null ? { text } : {}) } } : {}),
  });
  const problems = findings.filter((f) => f.severity === 'warning' || f.severity === 'error').length;

  return (
    <section
      className="ats-panel"
      aria-label={t('ats.title')}
      data-testid="ats-panel"
      data-problems={problems}
    >
      <p className="muted">
        {t('ats.hint')} <HelpTip topic="ats" term={t('ats.title')} />
      </p>
      <ul className="ats-list">
        {findings.map((f) => (
          <li
            key={f.rule}
            className={`ats-item ats-item--${f.severity}`}
            data-testid={`ats-${f.rule}`}
            data-severity={f.severity}
          >
            <span className="ats-item__icon" aria-hidden="true">
              {ICON[f.severity]}
            </span>
            <span className="visually-hidden">{t(`ats.severity.${f.severity}`)}: </span>
            <span>
              <strong>{t(`ats.${f.rule}.name`)}</strong> —{' '}
              {t(`ats.${f.rule}.${f.key}`, {
                count: f.count ?? 0,
                // Contact details are field ids; everything else is user text (headings, links).
                list: (f.details ?? [])
                  .map((d) => (f.rule === 'contact' ? t(`ats.contact.fields.${d}`) : d))
                  .join(', '),
                max: f.details?.[0] ?? '',
              })}
            </span>
          </li>
        ))}
      </ul>
      <p className="field-help">{t('ats.never')}</p>
    </section>
  );
}
