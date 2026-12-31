import {useTranslations, useLocale} from 'next-intl';
import Link from 'next/link';
import {euro} from '@/lib/money';
import type {ReportMovement} from '@/lib/reports';

export default function PeriodReportMovements({kind, mode, movements, total, timeZone, returnTo}: {
  kind: 'expense' | 'income';
  mode: 'overall' | 'fiscal';
  movements: ReportMovement[];
  total: number;
  timeZone: string;
  returnTo: string;
}) {
  const t = useTranslations('analytics');
  const locale = useLocale();
  const expense = kind === 'expense';
  const title = mode === 'overall'
    ? expense ? t('periodExpenses') : t('incomeForPeriod')
    : expense ? t('accountingPeriodCosts') : t('accountingPeriodIncome');
  const dateFormat = new Intl.DateTimeFormat(locale, mode === 'fiscal'
    ? {month: 'short', year: 'numeric', timeZone: 'UTC'}
    : {day: '2-digit', month: '2-digit', year: 'numeric', timeZone: expense ? 'UTC' : timeZone});

  return <section id={`report-${kind}-movements`} className="card period-report-movements">
    <h3>{title}</h3>
    <p className="muted">{mode === 'overall'
      ? expense ? t('eachRowShowsTheFullExpense') : t('eachRowShowsTheFullIncome')
      : t('eachRowShowsTheFullDocument')}</p>
    {movements.length ? <div className="period-report-movements-scroll" tabIndex={0} role="region" aria-label={title}>
      <table>
        <thead><tr>
          <th>{t('accountingPeriod')}</th>
          <th>{expense ? t('supplierPayee') : t('customer')}</th>
          <th>{t('description')}</th>
          <th>{t('taxRelevance')}</th>
          <th className="cell-right">{t('amount')}</th>
        </tr></thead>
        <tbody>{movements.map(movement => <tr key={movement.key}>
          <td>{movement.date ? dateFormat.format(movement.date) : '—'}</td>
          <td>{movement.party}</td>
          <td><Link href={`/${expense ? 'expenses' : 'incomes'}/${movement.recordId}?returnTo=${encodeURIComponent(returnTo)}`}>
            {movement.description || `${expense ? t('expense') : t('income')} #${movement.recordId}`}
          </Link></td>
          <td>{movement.fiscal ? t('yes') : t('no')}</td>
          <td className="cell-right">{euro(movement.amount, locale)}</td>
        </tr>)}</tbody>
        <tfoot><tr><th colSpan={4}>{t('total')}</th><th className="cell-right">{euro(total, locale)}</th></tr></tfoot>
      </table>
    </div> : <p className="muted">{t('noTransactionsInTheSelectedPeriod')}</p>}
  </section>;
}
