'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { euro, moneyTone, monthName } from '@/lib/money';

type Period = { year: number; month: number };
type MonthOption = { year: number; month: number };
type QuarterOption = { year: number; quarterIndex: number };
type Totals = {
  incassoTotale: number;
  incassoNonFiscale: number;
  speseTotali: number;
  utileNetto: number;
  usciteNonFiscali: number;
  nonSaldato: number;
  fattureScaduteCount: number;
  incassoFiscale: number;
  imponibileIncassi: number;
  usciteFiscali: number;
  utileFiscale: number;
  debitoIva: number;
  fattureNonInviate: number;
  fattureNonRicevute: number;
};

type FiscalState = {
  periods: Period[];
  totals: Totals;
};

type TrendState = {
  year: number;
  month: number;
  totals: Totals;
};

function monthValue(year: number, month: number) {
  return `${year}-${String(month).padStart(2, '0')}`;
}

function quarterValue(year: number, quarterIndex: number) {
  return `${year}-Q${quarterIndex + 1}`;
}

function fiscalQuarterLabel(periods: Period[]) {
  if (!periods.length) return '-';
  const first = periods[0];
  const last = periods[periods.length - 1];
  return `${monthName(first.month)} ${first.year} - ${monthName(last.month)} ${last.year}`;
}

function shortMonthName(month: number) {
  const label = new Intl.DateTimeFormat('it-IT', { month: 'short' }).format(new Date(2026, month - 1, 1)).replace('.', '');
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function compactQuarterLabel(periods: Period[]) {
  if (!periods.length) return '-';
  const first = periods[0];
  const last = periods[periods.length - 1];
  if (first.year === last.year) return `${shortMonthName(first.month)} - ${shortMonthName(last.month)} ${last.year}`;
  return `${shortMonthName(first.month)} ${first.year} - ${shortMonthName(last.month)} ${last.year}`;
}

function periodRangeQuery(periods: Period[]) {
  if (!periods.length) return '';
  const first = periods[0];
  const last = periods[periods.length - 1];
  return new URLSearchParams({
    billingPeriodFrom: monthValue(first.year, first.month),
    billingPeriodTo: monthValue(last.year, last.month)
  }).toString();
}

function periodLink(path: '/expenses' | '/incomes', periods: Period[], extra?: Record<string, string>) {
  const query = new URLSearchParams(periodRangeQuery(periods));
  Object.entries(extra ?? {}).forEach(([key, value]) => query.set(key, value));
  const qs = query.toString();
  return `${path}${qs ? `?${qs}` : ''}`;
}

function dateRangeForMonth(year: number, month: number) {
  const from = new Date(year, month - 1, 1);
  const to = new Date(year, month, 0);
  return {
    from: `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, '0')}-${String(from.getDate()).padStart(2, '0')}`,
    to: `${to.getFullYear()}-${String(to.getMonth() + 1).padStart(2, '0')}-${String(to.getDate()).padStart(2, '0')}`
  };
}

function dateRangeLink(path: '/expenses' | '/incomes', year: number, month: number, extra?: Record<string, string>) {
  const range = dateRangeForMonth(year, month);
  const query = new URLSearchParams(path === '/expenses'
    ? { orderDateFrom: range.from, orderDateTo: range.to }
    : { creditDateFrom: range.from, creditDateTo: range.to });
  Object.entries(extra ?? {}).forEach(([key, value]) => query.set(key, value));
  return `${path}?${query.toString()}`;
}

function monthReportLink(year: number, month: number) {
  return `/months/${year}/${month}?returnTo=${encodeURIComponent('/')}`;
}

function StatementMoneyRow({ label, value, highlight = false, warning = false, vat = false, href }: { label: string; value: number; highlight?: boolean; warning?: boolean; vat?: boolean; href?: string }) {
  const valueClass = [highlight ? 'money-highlight' : '', warning ? 'money-warning' : '', vat ? '' : ''].filter(Boolean).join(' ');
  const valueNode = <strong className={moneyTone(value, valueClass)}>{euro(value)}</strong>;

  const recordAddClass = warning ? `row-warning` : '';
  return <tr className={highlight ? `dashboard-statement-result ${recordAddClass}` : `${recordAddClass}`} title={valueClass}>
    <td>{label}</td>
    <td>{href ? <Link href={href}>{valueNode}</Link> : valueNode}</td>
  </tr>;
}

function StatementCountRow({ label, value, warning = false, href }: { label: string; value: number; warning?: boolean; href?: string }) {
  const valueNode = <strong className={warning ? 'money-warning' : ''}>{value}</strong>;

  return <tr className={warning ? 'row-warning' : ''}>
    <td>{label}</td>
    <td>{href ? <Link href={href}>{valueNode}</Link> : valueNode}</td>
  </tr>;
}

function dateRangeForPeriods(periods: Period[]) {
  if (!periods.length) return null;
  const orderedPeriods = [...periods].sort((a, b) => (a.year * 12 + a.month) - (b.year * 12 + b.month));
  const first = orderedPeriods[0];
  const last = orderedPeriods[orderedPeriods.length - 1];
  const from = new Date(first.year, first.month - 1, 1);
  const to = new Date(last.year, last.month, 0);
  return {
    from: `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, '0')}-${String(from.getDate()).padStart(2, '0')}`,
    to: `${to.getFullYear()}-${String(to.getMonth() + 1).padStart(2, '0')}-${String(to.getDate()).padStart(2, '0')}`
  };
}

function dateRangeLinkForPeriods(path: '/expenses' | '/incomes', periods: Period[], extra?: Record<string, string>) {
  const range = dateRangeForPeriods(periods);
  if (!range) return path;
  const query = new URLSearchParams(path === '/expenses'
    ? { orderDateFrom: range.from, orderDateTo: range.to }
    : { creditDateFrom: range.from, creditDateTo: range.to });
  Object.entries(extra ?? {}).forEach(([key, value]) => query.set(key, value));
  return `${path}?${query.toString()}`;
}

function PeriodOverviewCard({
  kind,
  overallState,
  fiscalState,
  selector,
  loading
}: {
  kind: 'month' | 'quarter' | 'year';
  overallState: FiscalState;
  fiscalState: FiscalState;
  selector: React.ReactNode;
  loading: boolean;
}) {
  const periods = overallState.periods;
  const overall = overallState.totals;
  const fiscal = fiscalState.totals;
  const isMonth = kind === 'month';
  const title = isMonth ? 'Andamento mese' : kind === 'quarter' ? 'Andamento trimestre' : 'Andamento anno';
  const subtitle = isMonth && periods[0]
    ? `${monthName(periods[0].month)} ${periods[0].year}`
    : periods.length ? compactQuarterLabel(periods) : 'Nessun mese concluso';
  const overallExpensesHref = dateRangeLinkForPeriods('/expenses', periods);
  const overallIncomesHref = dateRangeLinkForPeriods('/incomes', periods);
  const nonFiscalExpensesHref = dateRangeLinkForPeriods('/expenses', periods, {declared: 'no'});
  const nonFiscalIncomesHref = dateRangeLinkForPeriods('/incomes', periods, {fiscal: 'no'});
  const overallUnpaidHref = dateRangeLinkForPeriods('/expenses', periods, {paymentStatus: 'not_complete'});
  const overallOverdueHref = dateRangeLinkForPeriods('/expenses', periods, {paymentStatus: 'overdue'});
  const fiscalExpensesHref = periodLink('/expenses', periods, {declared: 'yes'});
  const fiscalIncomesHref = periodLink('/incomes', periods);
  const fiscalUnpaidHref = periodLink('/expenses', periods, {paymentStatus: 'not_complete', declared: 'yes'});
  const fiscalOverdueHref = periodLink('/expenses', periods, {paymentStatus: 'overdue', declared: 'yes'});
  const invoicesNotSentHref = periodLink('/incomes', periods, {fiscal: 'yes', invoiceStatusMode: 'not_emitted'});
  const invoicesNotReceivedHref = periodLink('/expenses', periods, {declared: 'yes', invoiceStatusMode: 'not_received'});
  const first = periods[0];
  const reportHref = first
    ? `/months/${first.year}/${first.month}?mode=overall${isMonth ? '' : `&period=${kind}`}&returnTo=${encodeURIComponent('/')}`
    : '/';

  return <section aria-busy={loading} className={`card dashboard-period-overview ${loading ? 'is-loading' : ''}`}>
    <header className="dashboard-statement-heading dashboard-period-overview-heading">
      <div><h2>{title}</h2><p className="muted">{subtitle}</p></div>
      {selector}
    </header>
    <div className="dashboard-period-overview-groups" style={loading ? {visibility: 'hidden'} : undefined}>
      <section className="dashboard-period-overview-group is-overall" aria-label="Andamento complessivo">
        <div className="dashboard-period-overview-group-heading"><span>Movimenti effettivi</span><h3>Andamento complessivo</h3></div>
        <p className="muted">Entrate sugli accrediti ricevuti e uscite sui pagamenti effettuati nel periodo, inclusi gli importi parziali.</p>
        <table className="dashboard-statement-table"><tbody>
          <StatementMoneyRow label="Entrate totali" value={overall.incassoTotale} href={overallIncomesHref} highlight />
          <StatementMoneyRow label="Uscite totali" value={overall.speseTotali} href={overallExpensesHref} />
          <StatementMoneyRow label="Utile netto" value={overall.utileNetto} highlight />
          <StatementMoneyRow label="Incasso non fiscale" value={overall.incassoNonFiscale} href={nonFiscalIncomesHref} />
          <StatementMoneyRow label="Spese non fiscali" value={overall.usciteNonFiscali} warning={overall.usciteNonFiscali > 0} href={nonFiscalExpensesHref} />
          <StatementMoneyRow label="Non saldato complessivo" value={overall.nonSaldato} warning={overall.nonSaldato > 0} href={overallUnpaidHref} />
          <StatementCountRow label="Scaduti complessivi" value={overall.fattureScaduteCount} warning={overall.fattureScaduteCount > 0} href={overallOverdueHref} />
        </tbody></table>
      </section>
      <section className="dashboard-period-overview-group is-fiscal" aria-label="Situazione fiscale">
        <div className="dashboard-period-overview-group-heading"><span>Periodo di competenza</span><h3>Situazione fiscale</h3></div>
        <table className="dashboard-statement-table"><tbody>
          <StatementMoneyRow label="Entrate fiscali" value={fiscal.incassoFiscale} href={fiscalIncomesHref} />
          <StatementMoneyRow label="Imponibile" value={fiscal.imponibileIncassi} />
          <StatementMoneyRow label="Uscite fiscali" value={fiscal.usciteFiscali} href={fiscalExpensesHref} />
          <StatementMoneyRow label="Utile fiscale" value={fiscal.utileFiscale} highlight />
          <StatementMoneyRow label="Non saldato fiscale" value={fiscal.nonSaldato} warning={fiscal.nonSaldato > 0} href={fiscalUnpaidHref} />
          <StatementMoneyRow label="Previsione saldo IVA" value={fiscal.debitoIva} vat highlight />
          <StatementCountRow label="Scaduti fiscali" value={fiscal.fattureScaduteCount} warning={fiscal.fattureScaduteCount > 0} href={fiscalOverdueHref} />
          <StatementCountRow label="Fatture non inviate" value={fiscal.fattureNonInviate} warning={fiscal.fattureNonInviate > 0} href={invoicesNotSentHref} />
          <StatementCountRow label="Fatture non ricevute" value={fiscal.fattureNonRicevute} warning={fiscal.fattureNonRicevute > 0} href={invoicesNotReceivedHref} />
        </tbody></table>
      </section>
    </div>
    <footer className="dashboard-statement-actions dashboard-period-overview-actions">
      <Link className="btn btn-lg btn-ghost" aria-disabled={loading} tabIndex={loading ? -1 : undefined} style={loading ? {pointerEvents: 'none'} : undefined} href={reportHref}>
        Apri Report {isMonth ? 'mensile' : kind === 'quarter' ? 'trimestrale' : 'annuale'}
        <span className="btn-icon" aria-hidden="true">→</span>
      </Link>
    </footer>
  </section>;
}

export default function DashboardFiscalAjax({annualYear, monthOptions, quarterOptions, initialTrend, initialTrendQuarter, initialMonth, initialQuarter}: {
  annualYear: number;
  monthOptions: MonthOption[];
  quarterOptions: QuarterOption[];
  initialTrend: TrendState;
  initialTrendQuarter: FiscalState;
  initialMonth: FiscalState;
  initialQuarter: FiscalState;
}) {
  const [kind, setKind] = useState<'month' | 'quarter' | 'year'>('month');
  const [month, setMonth] = useState(initialTrend.month);
  const [quarter, setQuarter] = useState(Math.floor(((initialTrendQuarter.periods[0]?.month ?? 1) - 1) / 3));
  const [overall, setOverall] = useState<FiscalState>({periods: [{year: initialTrend.year, month: initialTrend.month}], totals: initialTrend.totals});
  const [fiscal, setFiscal] = useState(initialMonth);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const requestId = useRef(0);

  async function load(nextKind: typeof kind, nextMonth = month, nextQuarter = quarter) {
    const id = ++requestId.current;
    setKind(nextKind);
    setMonth(nextMonth);
    setQuarter(nextQuarter);
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({type: `${nextKind}Overview`, year: String(annualYear), month: String(nextMonth), quarterIndex: String(nextQuarter)});
      const response = await fetch(`/api/dashboard/fiscal-summary?${params}`, {cache: 'no-store'});
      if (!response.ok) throw new Error('Impossibile caricare il riepilogo. Riprova.');
      const data = await response.json();
      if (id !== requestId.current) return;
      setOverall({periods: data.periods, totals: data.overallTotals});
      setFiscal({periods: data.periods, totals: data.fiscalTotals});
      const url = new URL(window.location.href);
      url.searchParams.set('overviewType', nextKind);
      url.searchParams.set('annualYear', String(annualYear));
      if (nextKind === 'month') url.searchParams.set('overviewMonth', monthValue(annualYear, nextMonth));
      if (nextKind === 'quarter') url.searchParams.set('overviewQuarter', quarterValue(annualYear, nextQuarter));
      window.history.replaceState(null, '', `${url.pathname}?${url.searchParams}`);
    } catch (cause) {
      if (id === requestId.current) setError(cause instanceof Error ? cause.message : 'Impossibile caricare il riepilogo.');
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }

  useEffect(() => {
    const selected = new URL(window.location.href).searchParams.get('overviewType');
    if (selected === 'quarter' || selected === 'year') void load(selected);
    // Restore the selected view once when the dashboard mounts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div className="dashboard-unified-overview">
    {error ? <p role="alert">{error} <button type="button" className="btn btn-default" onClick={() => void load(kind)}>Riprova</button></p> : null}
    <PeriodOverviewCard kind={kind} overallState={overall} fiscalState={fiscal} loading={loading}
      selector={<div className="dashboard-overview-controls">
        <div className="trend-mode-toggle report-period-type-toggle report-sliding-toggle" role="group" aria-label="Tipo periodo andamento">
          {([['month', 'Mese'], ['quarter', 'Trimestre'], ['year', 'Anno']] as const).map(([value, label]) =>
            <button type="button" key={value} className={`btn-lg trend-mode-button${kind === value ? ' is-active' : ''}`} aria-pressed={kind === value} onClick={() => void load(value)}>{label}</button>)}
        </div>
        {kind === 'month' ? <div className="btn-group month-report-month-nav" role="group" aria-label="Mese andamento">
          {monthOptions.map(option => <button type="button" key={option.month} className={`btn-lg btn-action month-report-month-button${month === option.month ? ' btn-active' : ''}`} aria-pressed={month === option.month} onClick={() => void load('month', option.month)}>{shortMonthName(option.month)}</button>)}
        </div> : null}
        {kind === 'quarter' ? <div className="btn-group month-report-month-nav month-report-quarter-nav" role="group" aria-label="Trimestre andamento">
          {quarterOptions.map(option => <button type="button" key={option.quarterIndex} className={`btn-lg btn-action month-report-month-button${quarter === option.quarterIndex ? ' btn-active' : ''}`} aria-pressed={quarter === option.quarterIndex} onClick={() => void load('quarter', month, option.quarterIndex)}>T{option.quarterIndex + 1}</button>)}
        </div> : null}
      </div>}/>
  </div>;
}
