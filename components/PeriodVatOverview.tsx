import {useTranslations, useLocale} from 'next-intl';
import ExpandableChart, {ChartTitle} from './ExpandableChart';
import VatAdjustment from './VatAdjustment';
import {vatQuarterSummary, vatBalance, vatCents, type VatQuarter} from '@/lib/vat-adjustment';
import Link from 'next/link';
import {moneyTone} from '@/lib/money';
import {currencyDecimal} from '@/lib/currency-input';

type MonthVatTotals = {
  incassoFiscale: number;
  imponibileIncassi: number;
  ivaGenerataIncassi: number;
  ivaDetraibileSpese: number;
  ivaSaldoVersato: number;
  rettificaIva?: number;
};

type MonthVatData = {year: number; month: number; totals: MonthVatTotals};

function periodHref(path: '/expenses' | '/incomes', from: MonthVatData, to: MonthVatData, includeCurrentMonth: boolean, returnTo?: string) {
  const query = new URLSearchParams({mode: 'fiscal'});
  if (from.month !== to.month) query.set('period', 'quarter');
  if (includeCurrentMonth) query.set('includeCurrentMonth', '1');
  if (returnTo) query.set('returnTo', returnTo);
  return `/months/${from.year}/${from.month}?${query}#report-${path === '/expenses' ? 'expense' : 'income'}-movements`;
}

export default function PeriodVatOverview({months, periodType, includeCurrentMonth = false, returnTo, quarters = [], restricted = false}: {
  quarters?: VatQuarter[]; restricted?: boolean;
  months: MonthVatData[]; periodType: 'month' | 'quarter' | 'year'; includeCurrentMonth?: boolean; returnTo?: string;
}) {
  const t = useTranslations('analytics');
  const locale = useLocale();
  function euro(value: number) {
    return new Intl.NumberFormat(locale, {style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2}).format(value);
  }
  function monthLabel(month: number) {
    const label = new Intl.DateTimeFormat(locale, {month: 'long'}).format(new Date(2026, month - 1, 1));
    return `${label.charAt(0).toUpperCase()}${label.slice(1)}`;
  }
  const sourceRows = periodType !== 'year'
    ? months.map(item => ({
        key: `${item.year}-${item.month}`, label: monthLabel(item.month), from: item, to: item,
        fiscalIncome: item.totals.incassoFiscale, taxableIncome: item.totals.imponibileIncassi,
        generated: item.totals.ivaGenerataIncassi, deductible: item.totals.ivaDetraibileSpese,
        adjustment: item.totals.rettificaIva ?? 0, settled: item.totals.ivaSaldoVersato
      }))
    : [0, 1, 2, 3].map(index => {
        const quarterMonths = months.filter(item => Math.floor((item.month - 1) / 3) === index);
        return {
          key: `quarter-${index + 1}`, label: t('quarterNumber', {v0: index + 1}),
          from: quarterMonths[0], to: quarterMonths[quarterMonths.length - 1],
          fiscalIncome: quarterMonths.reduce((sum, item) => sum + item.totals.incassoFiscale, 0),
          taxableIncome: quarterMonths.reduce((sum, item) => sum + item.totals.imponibileIncassi, 0),
          generated: quarterMonths.reduce((sum, item) => sum + item.totals.ivaGenerataIncassi, 0),
          deductible: quarterMonths.reduce((sum, item) => sum + item.totals.ivaDetraibileSpese, 0),
          adjustment: quarterMonths.reduce((sum, item) => sum + (item.totals.rettificaIva ?? 0), 0),
          settled: quarterMonths.reduce((sum, item) => sum + item.totals.ivaSaldoVersato, 0)
        };
      }).filter((row): row is typeof row & {from: MonthVatData; to: MonthVatData} => Boolean(row.from && row.to));

  // Round the liability once per quarter so reconciled and paid quarters sum to zero.
  let runningBalance = 0;
  let runningBase = 0;
  const rows = sourceRows.map(row => {
    const balance = vatBalance(row.generated, row.deductible, row.settled, row.adjustment);
    runningBalance += vatCents(balance);
    runningBase += row.generated - row.deductible + row.adjustment - row.settled;
    const progressive = periodType === 'year' ? runningBalance / 100 : vatCents(runningBase) / 100;
    return {...row, balance, progressive};
  });
  const totals = rows.reduce((result, row) => ({
    fiscalIncome: result.fiscalIncome + row.fiscalIncome,
    taxableIncome: result.taxableIncome + row.taxableIncome,
    generated: result.generated + row.generated,
    deductible: result.deductible + row.deductible,
    adjustment: result.adjustment + row.adjustment,
    settled: result.settled + row.settled
  }), {fiscalIncome: 0, taxableIncome: 0, generated: 0, deductible: 0, adjustment: 0, settled: 0});
  const balance = periodType === 'year' ? runningBalance / 100 :
    vatBalance(totals.generated, totals.deductible, totals.settled, totals.adjustment);
  const adjusted = rows.some(row => row.adjustment !== 0) || quarters.some(q => q.entry && !q.entry.cancelled);
  const editor = (q: VatQuarter) => <VatAdjustment key={q.year + '-' + q.quarter + '-' + q.entry?.version + '-' + q.calculated} data={q}/>;
  const effectiveRate = totals.fiscalIncome ? totals.generated / totals.fiscalIncome * 100 : 0;
  const periodLabel = periodType === 'month' ? t('selectedMonth') : periodType === 'quarter' ? t('selectedQuarter') : t('selectedYear');

  const reconciliations = quarters.filter(q => q.editable || (q.entry && !q.entry.cancelled));

  return <section id="iva" className="card report-vat-statement">
    <ExpandableChart chart="vatSummary" className="grid">
      <header className="report-vat-statement-heading">
        <div><span className="report-vat-eyebrow">{t('taxStatement')}</span><ChartTitle><h2>{t('vatPosition')}</h2></ChartTitle><p className="muted">{t('transactionsForThe')} {periodLabel}.</p></div>
        <div className={`report-vat-balance ${balance > 0 ? 'is-debit' : balance < 0 ? 'is-credit' : ''}`}>
          <span>{balance > 0 ? t('amountPayable') : balance < 0 ? t('creditBalance') : t('zeroBalance')}</span><strong>{euro(balance)}</strong>
        </div>
      </header>

      <div className="report-vat-foundation">
        <div><span>{t('taxableSales')}</span><strong>{euro(totals.fiscalIncome)}</strong><small>{t('vatInclusiveAmounts')}</small></div>
        <div><span>{t('taxableIncome')}</span><strong>{euro(totals.taxableIncome)}</strong><small>{t('taxableSalesExcludingVat')}</small></div>
        <div><span>{t('effectiveRate')}</span><strong>{effectiveRate.toFixed(1).replace('.', currencyDecimal(locale))}%</strong><small>{t('outputVatOnTaxableSales')}</small></div>
      </div>
    </ExpandableChart>
    <ExpandableChart chart="vatBalance" showTitle>
      <div className={'report-vat-equation' + (adjusted ? ' with-adjustment' : '')}>
        <div className="is-generated"><span>{t('outputVat')}</span><strong>{euro(totals.generated)}</strong></div><b aria-hidden="true">−</b>
        <div className="is-deductible"><span>{t('deductibleVat')}</span><strong>{euro(totals.deductible)}</strong></div><b aria-hidden="true">{adjusted ? '+' : '−'}</b>
        {adjusted && <><div className="is-adjustment"><span>{t('quarterlyVatAdjustment')}</span><strong>{euro(totals.adjustment)}</strong></div><b aria-hidden="true">−</b></>}
        <div className="is-settled"><span>{t('vatAlreadyPaid')}</span><strong>{euro(totals.settled)}</strong></div><b aria-hidden="true">=</b>
        <div className="is-balance"><span>{adjusted ? t('adjustedBalance') : t('estimatedBalance')}</span><strong className={moneyTone(balance)}>{euro(balance)}</strong></div>
      </div>
    </ExpandableChart>
    {periodType !== 'year' && quarters.map(editor)}
    {periodType === 'month' && !quarters.length && <Link href={`/months/${months[0].year}/${months[0].month}?mode=vat&period=quarter&includeCurrentMonth=1#iva`}>{t('openQuarterToAdjustVat')}</Link>}
    {periodType !== 'month' && <>
      <ExpandableChart chart="vatDetails" showTitle presentation={<div className="report-table-scroll">
        <table><thead><tr><th>{t('period')}</th><th>{t('output')}</th><th>{t('deductible')}</th>{adjusted && <th>{t('adjustment')}</th>}<th>{t('paid')}</th><th>{t('balance')}</th><th>{t('runningBalance')}</th></tr></thead>
          <tbody>{rows.map(row => <tr key={row.key}>
            <th>{row.label}</th><td>{euro(row.generated)}</td><td>{euro(row.deductible)}</td>
            {adjusted && <td>{euro(row.adjustment)}</td>}<td>{euro(row.settled)}</td>
            <td className={moneyTone(row.balance)}>{euro(row.balance)}</td><td>{euro(row.progressive)}</td>
          </tr>)}</tbody>
        </table>
        <p className="muted report-vat-note">{t('theRunningBalanceExcludesVatCredits')}</p>
      </div>}>
        <div className="report-vat-periods-heading"><h3>{t('detailsBy')} {periodType === 'quarter' ? t('monthLower') : t('quarterLower')}</h3><p className="muted">{t('balanceBreakdownAndRunningBalanceFor')}</p></div>
      </ExpandableChart>
      <div className="report-vat-period-list" role="list">
        {rows.map(row => <article className="report-vat-period" role="listitem" key={row.key}>
          <header>
            <div><span>{t('period')}</span><h4>{row.label}</h4></div>
            <div className={moneyTone(row.balance, 'report-vat-period-balance')}><span>{row.balance > 0 ? t('debitBalance') : row.balance < 0 ? t('credit') : t('balanced')}</span><strong>{euro(row.balance)}</strong></div>
          </header>
          <div className="report-vat-period-values">
            <div><span>{t('taxableSales')}</span><strong>{euro(row.fiscalIncome)}</strong></div>
            <div><span>{t('taxableIncome')}</span><strong>{euro(row.taxableIncome)}</strong></div>
            <div className="is-generated"><span>{t('outputVat')}</span><strong>{euro(row.generated)}</strong></div>
            <div className="is-deductible"><span>{t('deductibleVat')}</span><strong>{euro(row.deductible)}</strong></div>
            {row.adjustment !== 0 && <div><span>{t('vatAdjustment')}</span><strong>{euro(row.adjustment)}</strong></div>}
            <div className="is-settled"><span>{t('vatPaid')}</span><strong>{euro(row.settled)}</strong></div>
          </div>
          {periodType === 'year' && quarters.filter(q => q.quarter === Math.ceil(row.to.month / 3)).map(editor)}
          <footer>
            {!restricted && <nav aria-label={t('transactions', {v0: row.label})}><Link href={periodHref('/incomes', row.from, row.to, includeCurrentMonth, returnTo)}>{t('viewIncome')}</Link><Link href={periodHref('/expenses', row.from, row.to, includeCurrentMonth, returnTo)}>{t('viewExpenses')}</Link></nav>}
            <div><span>{t('runningBalance')}</span><strong className={moneyTone(row.progressive)}>{euro(row.progressive)}</strong></div>
          </footer>
        </article>)}
      </div>
      <p className="muted report-vat-note">{t('theRunningBalanceCoversOnlyTransactions')}</p>
    </>}
    {reconciliations.length > 0 && <ExpandableChart hidden chart="vatReconciliation" showTitle presentation={<div className="report-table-scroll">
      <table><thead><tr><th>{t('quarterLabel')}</th><th>{t('status')}</th><th>{t('beforeAdjustment')}</th><th>{t('adjustment')}</th><th>{t('residual')}</th></tr></thead>
        <tbody>{reconciliations.map(q => {
          const {active, drift, residual, adjustment, balance} = vatQuarterSummary(q);
          const status = drift ? t('reviewRequired') : active ? t('reconciled') : q.entry ? t('cancelled') : '—';
          return <tr key={q.quarter}>
            <th>{t('quarterNumber', {v0: q.quarter})} {q.year}</th><td>{status}</td><td>{euro(residual / 100)}</td>
            <td>{active ? euro(adjustment / 100) : '—'}</td>
            <td className={moneyTone(balance)}>{euro(balance / 100)}</td>
          </tr>;
        })}</tbody>
      </table>
    </div>}/>}
  </section>;
}
