import { useTranslation } from 'react-i18next';
import { FileReport } from './FileReport';
import { leftOutText, reportText, type LeftOut } from './problem-text';

/** What an imported file had that is not in the CV (ADR 0042). */
export function LeftOutList({ leftOut }: { leftOut: LeftOut }) {
  const { t } = useTranslation();
  if (leftOut.items.length === 0) return null;
  const items = leftOut.items.map((item) => ({ ...item, text: leftOutText(t, item) }));
  const rest = leftOut.count - items.length;
  const more = rest > 0 ? [t('leftOut.more', { count: rest })] : [];
  const title = t('leftOut.title');
  return (
    <FileReport
      title={title}
      items={items}
      notes={[...more, t('leftOut.hint')]}
      report={reportText(t, [title], items, more)}
      about={leftOut}
      testId="left-out"
    />
  );
}
