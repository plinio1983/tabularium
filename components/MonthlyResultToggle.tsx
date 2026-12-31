import {useTranslations} from 'next-intl';
export default function MonthlyResultToggle({net, onChange}: {net: boolean; onChange: (net: boolean) => void}) {
  const t = useTranslations('analytics');
  return <div className="trend-mode-toggle report-sliding-toggle quarter-report-result-toggle" role="group" aria-label={t('monthlyResult')}>
    <button type="button" className={`trend-mode-button${!net ? ' is-active' : ''}`} aria-pressed={!net} onClick={() => onChange(false)}>{t('gross')}</button>
    <button type="button" className={`trend-mode-button${net ? ' is-active' : ''}`} aria-pressed={net} onClick={() => onChange(true)}>{t('net')}</button>
  </div>;
}
