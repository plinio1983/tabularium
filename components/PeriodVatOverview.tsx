import ExpandableChart, {ChartTitle} from './ExpandableChart';
import ReportChartViewer from './ReportChartViewer';
import VatAdjustment from './VatAdjustment';
import {vatQuarterSummary, vatBalance, vatCents, type VatQuarter} from '@/lib/vat-adjustment';
import Link from 'next/link';
import {moneyTone} from '@/lib/money';

type MonthVatTotals = {
  incassoFiscale: number;
  imponibileIncassi: number;
  ivaGenerataIncassi: number;
  ivaDetraibileSpese: number;
  ivaSaldoVersato: number;
  rettificaIva?: number;
};

type MonthVatData = {year: number; month: number; totals: MonthVatTotals};

function euro(value: number) {
  return new Intl.NumberFormat('it-IT', {style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2}).format(value);
}

function monthLabel(month: number) {
  const label = new Intl.DateTimeFormat('it-IT', {month: 'long'}).format(new Date(2026, month - 1, 1));
  return `${label.charAt(0).toUpperCase()}${label.slice(1)}`;
}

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
          key: `quarter-${index + 1}`, label: `${index + 1}° trimestre`,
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
  const periodLabel = periodType === 'month' ? 'mese selezionato' : periodType === 'quarter' ? 'trimestre selezionato' : 'anno selezionato';

  const first = months[0];
  const label = periodType === 'year' ? first.year : periodType === 'quarter'
    ? `${Math.ceil(first.month / 3)}° trimestre ${first.year}` : `${monthLabel(first.month)} ${first.year}`;
  const reconciliations = quarters.filter(q => q.editable || (q.entry && !q.entry.cancelled));

  return <ReportChartViewer key={label} label={`${label} · IVA`}>
    <section id="iva" className="card report-vat-statement">
      <ExpandableChart chart="vatSummary" className="grid">
        <header className="report-vat-statement-heading">
          <div><span className="report-vat-eyebrow">Prospetto fiscale</span><ChartTitle><h2>Situazione IVA</h2></ChartTitle><p className="muted">Movimenti di competenza del {periodLabel}.</p></div>
          <div className={`report-vat-balance ${balance > 0 ? 'is-debit' : balance < 0 ? 'is-credit' : ''}`}>
            <span>{balance > 0 ? 'Saldo a debito' : balance < 0 ? 'Saldo a credito' : 'Saldo in equilibrio'}</span><strong>{euro(balance)}</strong>
          </div>
        </header>

        <div className="report-vat-foundation">
          <div><span>Entrate fiscali</span><strong>{euro(totals.fiscalIncome)}</strong><small>Importi IVA inclusa</small></div>
          <div><span>Imponibile</span><strong>{euro(totals.taxableIncome)}</strong><small>Entrate fiscali al netto dell’IVA</small></div>
          <div><span>Aliquota effettiva</span><strong>{effectiveRate.toFixed(1).replace('.', ',')}%</strong><small>IVA generata sulle entrate fiscali</small></div>
        </div>
      </ExpandableChart>
      <ExpandableChart chart="vatBalance" showTitle>
        <div className={'report-vat-equation' + (adjusted ? ' with-adjustment' : '')}>
          <div className="is-generated"><span>IVA generata</span><strong>{euro(totals.generated)}</strong></div><b aria-hidden="true">−</b>
          <div className="is-deductible"><span>IVA detraibile</span><strong>{euro(totals.deductible)}</strong></div><b aria-hidden="true">{adjusted ? '+' : '−'}</b>
          {adjusted && <><div className="is-adjustment"><span>Rettifica IVA trimestrale</span><strong>{euro(totals.adjustment)}</strong></div><b aria-hidden="true">−</b></>}
          <div className="is-settled"><span>IVA già liquidata</span><strong>{euro(totals.settled)}</strong></div><b aria-hidden="true">=</b>
          <div className="is-balance"><span>{adjusted ? 'Saldo rettificato' : 'Saldo stimato'}</span><strong className={moneyTone(balance)}>{euro(balance)}</strong></div>
        </div>
      </ExpandableChart>
      {periodType !== 'year' && quarters.map(editor)}
      {periodType === 'month' && !quarters.length && <Link href={`/months/${months[0].year}/${months[0].month}?mode=vat&period=quarter&includeCurrentMonth=1#iva`}>Apri il trimestre per la rettifica IVA →</Link>}
      {periodType !== 'month' && <>
        <ExpandableChart chart="vatDetails" showTitle presentation={<div className="report-table-scroll">
          <table><thead><tr><th>Periodo</th><th>Generata</th><th>Detraibile</th>{adjusted && <th>Rettifica</th>}<th>Liquidata</th><th>Saldo</th><th>Progressivo</th></tr></thead>
            <tbody>{rows.map(row => <tr key={row.key}>
              <th>{row.label}</th><td>{euro(row.generated)}</td><td>{euro(row.deductible)}</td>
              {adjusted && <td>{euro(row.adjustment)}</td>}<td>{euro(row.settled)}</td>
              <td className={moneyTone(row.balance)}>{euro(row.balance)}</td><td>{euro(row.progressive)}</td>
            </tr>)}</tbody>
          </table>
          <p className="muted report-vat-note">Il progressivo esclude i crediti IVA dei periodi precedenti.</p>
        </div>}>
          <div className="report-vat-periods-heading"><h3>Dettaglio per {periodType === 'quarter' ? 'mese' : 'trimestre'}</h3><p className="muted">Composizione del saldo e progressivo nel periodo selezionato.</p></div>
        </ExpandableChart>
        <div className="report-vat-period-list" role="list">
          {rows.map(row => <article className="report-vat-period" role="listitem" key={row.key}>
            <header>
              <div><span>Periodo</span><h4>{row.label}</h4></div>
              <div className={moneyTone(row.balance, 'report-vat-period-balance')}><span>{row.balance > 0 ? 'A debito' : row.balance < 0 ? 'A credito' : 'In equilibrio'}</span><strong>{euro(row.balance)}</strong></div>
            </header>
            <div className="report-vat-period-values">
              <div><span>Entrate fiscali</span><strong>{euro(row.fiscalIncome)}</strong></div>
              <div><span>Imponibile</span><strong>{euro(row.taxableIncome)}</strong></div>
              <div className="is-generated"><span>IVA generata</span><strong>{euro(row.generated)}</strong></div>
              <div className="is-deductible"><span>IVA detraibile</span><strong>{euro(row.deductible)}</strong></div>
              {row.adjustment !== 0 && <div><span>Rettifica IVA</span><strong>{euro(row.adjustment)}</strong></div>}
              <div className="is-settled"><span>IVA liquidata</span><strong>{euro(row.settled)}</strong></div>
            </div>
            {periodType === 'year' && quarters.filter(q => q.quarter === Math.ceil(row.to.month / 3)).map(editor)}
            <footer>
              {!restricted && <nav aria-label={`Movimenti ${row.label}`}><Link href={periodHref('/incomes', row.from, row.to, includeCurrentMonth, returnTo)}>Vedi entrate</Link><Link href={periodHref('/expenses', row.from, row.to, includeCurrentMonth, returnTo)}>Vedi spese</Link></nav>}
              <div><span>Progressivo</span><strong className={moneyTone(row.progressive)}>{euro(row.progressive)}</strong></div>
            </footer>
          </article>)}
        </div>
        <p className="muted report-vat-note">Il progressivo considera soltanto i movimenti del periodo selezionato e non eventuali crediti IVA provenienti da periodi precedenti.</p>
      </>}
      {reconciliations.length > 0 && <ExpandableChart hidden chart="vatReconciliation" showTitle presentation={<div className="report-table-scroll">
        <table><thead><tr><th>Trimestre</th><th>Stato</th><th>Prima della rettifica</th><th>Rettifica</th><th>Residuo</th></tr></thead>
          <tbody>{reconciliations.map(q => {
            const {active, drift, residual, adjustment, balance} = vatQuarterSummary(q);
            const status = drift ? 'Da verificare' : active ? 'Riconciliato' : q.entry ? 'Annullata' : '—';
            return <tr key={q.quarter}>
              <th>{q.quarter}° {q.year}</th><td>{status}</td><td>{euro(residual / 100)}</td>
              <td>{active ? euro(adjustment / 100) : '—'}</td>
              <td className={moneyTone(balance)}>{euro(balance / 100)}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>}/>}
    </section>
  </ReportChartViewer>;
}
