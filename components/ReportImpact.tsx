'use client';

import {useLayoutEffect, useRef, useState} from 'react';
import {percentageChange, type MonthPeriod} from '@/lib/month-comparison';
import type {ImpactGroup, ImpactRow} from '@/lib/report-impact';

type Props = {groups: ImpactGroup[]; periods: MonthPeriod[]; comparison: MonthPeriod[]; returnTo: string};
const names = {suppliers: 'Fornitori', employees: 'Dipendenti', customers: 'Clienti'};
const singular = {suppliers: 'fornitore', employees: 'dipendente', customers: 'cliente'};
const months = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic'];
const currency = new Intl.NumberFormat('it-IT', {style: 'currency', currency: 'EUR'});
const percent = new Intl.NumberFormat('it-IT', {maximumFractionDigits: 1});
const money = (cents: number) => currency.format(cents / 100);
const share = (amount: number, base: number) => base ? percent.format(amount / base * 100) + '%' : '—';
const sum = (rows: ImpactRow[]) => rows.reduce((total, row) => total + row.total, 0);

function range(periods: MonthPeriod[]) {
  const first = periods[0], last = periods[periods.length - 1];
  return months[first.month - 1] + (periods.length > 1 ? ' – ' + months[last.month - 1] : '') + ' ' + first.year;
}

type CardProps = Pick<Props, 'periods' | 'returnTo' | 'comparison'> & {group: ImpactGroup};
function Detail({row, periods, returnTo, group, comparison}: CardProps & {row: ImpactRow}) {
  const monthly = periods.map(({month}) => ({
    month, amount: row.movements.reduce((total, item) => total + (item.month === month ? item.amount : 0), 0),
  }));
  const max = Math.max(1, ...monthly.map(m => m.amount));
  const payroll = group.kind === 'employees';
  return <div className="impact-detail">
    <p>{range(comparison)} <b>{money(row.previous)}</b></p>
    {payroll && <>
      <p>Netto <b>{money(row.net)}</b></p>
      <p>Compensi extra <b>{money(row.extra)}</b></p>
      <p>Media mensile <b>{money(row.total / periods.length)}</b></p>
    </>}
    {periods.length > 1 && <div className="impact-months" aria-label="Andamento mensile">
      {monthly.map(({month, amount}) => <div key={month}>
        <span>{months[month - 1]}</span><div className="impact-track"><i style={{width: amount / max * 100 + '%'}}/></div>
        <span>{money(amount)}</span>
      </div>)}
    </div>}
    <strong>{payroll ? 'Buste paga' : 'Movimenti'} ({row.movements.length})</strong>
    <div className="impact-records">
      {row.movements.map(item => <a key={item.id} href={`/${group.kind === 'customers' ? 'incomes' : 'expenses'}/${item.id}?returnTo=${encodeURIComponent(returnTo)}`}>
        <span>{months[item.month - 1]} · #{item.id}</span><b>{money(item.amount)} ↗</b>
      </a>)}
    </div>
  </div>;
}

function ImpactCard({group, periods, returnTo, category, comparison}: CardProps & {category: boolean}) {
  const {kind, rows, total, base, excluded} = group;
  const [all, setAll] = useState(false);
  const [filters, setFilters] = useState(false);
  const [query, setQuery] = useState('');
  const [ids, setIds] = useState<number[]>([]);
  const [detail, setDetail] = useState<number | null>(null);
  const [expanded, setExpanded] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const matches = rows.filter(row => row.name.toLowerCase().includes(query.trim().toLowerCase()));
  const selected = ids.length ? rows.filter(row => ids.includes(row.id)) : matches;
  const visible = all ? selected : selected.slice(0, 5);
  const others = selected.slice(5);
  const denominator = category ? total : base;
  const income = kind === 'customers';
  const subject = income ? 'entrate' : 'spese';
  const filtered = Boolean(ids.length || query);
  const title = names[kind];
  const comparisonLabel = range(comparison);
  const countLabel = rows.length === 1 ? singular[kind] : title.toLowerCase();

  function line(label: string, amount: number, previous: number) {
    const delta = percentageChange(amount, previous);
    const tone = !delta ? '' : (delta > 0) === income ? 'is-positive' : 'is-negative';
    return <>
      <span className="impact-pair"><strong>{label}</strong><b>{share(amount, denominator)}</b></span>
      <span className="impact-track"><i style={{width: denominator ? Math.min(100, amount / denominator * 100) + '%' : 0}}/></span>
      <span className="impact-pair"><span>{money(amount)}</span>
        <span className={tone} title={comparisonLabel + ' · ' + money(previous)}>{delta === null ? '—' : (delta > 0 ? '+' : '') + percent.format(delta) + '%'}</span>
      </span>
    </>;
  }

  useLayoutEffect(() => {
    if (expanded) dialog.current?.showModal();
  }, [expanded]);

  const content = <>
    <div className="impact-summary">
      <strong>{money(total)}</strong>
      <span>{base ? share(total, base) + ' delle ' + subject + ' · ' : ''}{rows.length} {countLabel}</span>
    </div>
    {kind === 'employees' && <small>Netto e compensi extra registrati in busta paga.</small>}
    {rows.length > 0 ? <>
      <div className="impact-pair">
        <small>{category ? 'Quota della categoria' : 'Quota delle ' + subject}</small>
        <button type="button" className="impact-action" aria-expanded={filters} onClick={() => {
          if (filters && ids.length) setQuery('');
          setFilters(!filters);
        }}>
          {filters ? 'Fine' : 'Filtra'}{ids.length ? ` (${ids.length})` : ''}
        </button>
      </div>
      {filters && <div className="impact-filter">
        <input type="search" aria-label={'Cerca ' + title} placeholder="Cerca per nome" value={query} onChange={event => setQuery(event.target.value)}/>
        {!!ids.length && <small>La ricerca filtra i nomi disponibili. Il grafico mostra tutti i nomi selezionati.</small>}
        {!matches.length && <small>Nessun nome trovato.</small>}
        <div>{matches.map(row => <label key={row.id}>
          <input type="checkbox" checked={ids.includes(row.id)} onChange={event =>
            setIds(event.target.checked ? [...ids, row.id] : ids.filter(id => id !== row.id))}/>
          {row.name}
        </label>)}</div>
      </div>}
      {filtered && <div className="impact-pair">
        <small>{query && !ids.length ? '“' + query + '” · ' : ''}{selected.length} {selected.length === 1 ? 'risultato' : 'risultati'} · {money(sum(selected))}</small>
        <button className="impact-action" type="button" onClick={() => {setQuery(''); setIds([]);}}>Azzera</button>
      </div>}
      {visible.map(row => <div className="impact-entry" key={row.id}>
        <button type="button" aria-expanded={detail === row.id} onClick={() => setDetail(detail === row.id ? null : row.id)}>
          {line(row.name, row.total, row.previous)}
        </button>
        {detail === row.id && <Detail {...{row, periods, returnTo, group, comparison}}/>}
      </div>)}
      {!all && others.length > 0 && <button className="impact-other" type="button" onClick={() => setAll(true)}>
        {line('Altri (' + others.length + ')', sum(others), others.reduce((s, row) => s + row.previous, 0))}
      </button>}
      {others.length > 0 && <button className="impact-action" type="button" onClick={() => setAll(!all)}>
        {all ? 'Mostra meno' : `Mostra tutti (${selected.length})`}
      </button>}
      {!filtered && base > 0 && rows.length >= 3 && <p className="impact-note">I primi 3 {title.toLowerCase()} rappresentano il <b>{share(sum(rows.slice(0, 3)), base)}</b> delle {subject}.</p>}
    </> : <p className="impact-note">Nessun movimento associato nel periodo.</p>}
    {excluded.length > 0 && <div className="impact-excluded">
      <strong>Fuori classifica</strong>
      {excluded.map(item => <div key={item.label} className="impact-pair"><span>{item.label}</span><b>{money(item.amount)}</b></div>)}
    </div>}
  </>;

  return <>
    <article className={'card impact-card ' + kind}>
      <div className="impact-pair">
        <h3>{title}</h3>
        <button type="button" className="impact-action" onClick={() => setExpanded(true)}>Ingrandisci</button>
      </div>
      {content}
    </article>
    <dialog className={'impact-card impact-dialog ' + kind} ref={dialog} aria-label={title} onClose={() => setExpanded(false)}>
      {expanded && <>
        <div className="impact-pair">
          <h3>{title}</h3>
          <button type="button" className="impact-action" onClick={() => dialog.current?.close()}>Chiudi</button>
        </div>
        <p className="impact-period">{range(periods)} · Variazione rispetto a {comparisonLabel}</p>
        {content}
      </>}
    </dialog>
  </>;
}

export default function ReportImpact({groups, periods, comparison, returnTo}: Props) {
  const [active, setActive] = useState(groups[0].kind);
  const [category, setCategory] = useState(false);
  return <section className="report-impact" aria-label="Incidenza economica">
    <div className="impact-heading">
      <h2>Incidenza economica</h2>
      <div className="impact-switch" role="group" aria-label="Base percentuale">
        <button type="button" aria-pressed={!category} onClick={() => setCategory(false)}>Sul totale</button>
        <button type="button" aria-pressed={category} onClick={() => setCategory(true)}>Sulla categoria</button>
      </div>
    </div>
    <p>{range(periods)} · Variazione rispetto a {range(comparison)}. Il trattino indica che manca una base di confronto. Seleziona un nome per vedere i movimenti.</p>
    <div className="impact-switch impact-tabs" role="group" aria-label="Anagrafiche">
      {groups.map(({kind}) => <button key={kind} type="button" aria-pressed={kind === active} onClick={() => setActive(kind)}>{names[kind]}</button>)}
    </div>
    <div className="impact-grid">
      {groups.map(group => <div key={group.kind} className={active === group.kind ? 'is-active' : ''}
        onClickCapture={() => setActive(group.kind)} onFocusCapture={() => setActive(group.kind)}>
        <ImpactCard {...{group, periods, returnTo, category, comparison}}/>
      </div>)}
    </div>
  </section>;
}
