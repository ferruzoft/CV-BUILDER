import { useTranslation } from 'react-i18next';

export function PlaceholderScreen({ phase }: { phase: number }) {
  const { t } = useTranslation();
  return <p className="placeholder">{t('placeholder.comingIn', { phase })}</p>;
}
