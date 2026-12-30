'use client';

import ExpandableChart, {ChartExpanded} from './ExpandableChart';
import {impactLimit, impactRing} from '@/lib/impact-ring';
import {ChartViewer, titles} from './ReportChartViewer';
import {useContext, useEffect, useMemo, useRef, useState} from 'react';
import {percentageChange, type MonthPeriod} from '@/lib/month-comparison';
import type {ImpactGroup, ImpactKind, ImpactRow} from '@/lib/report-impact';

type Props = {groups: ImpactGroup[]; periods: MonthPeriod[]; comparison: MonthPeriod[]; returnTo: string};
const slideOrder: ImpactKind[] = ['suppliers', 'customers', 'employees'];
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

const sliceColors = ['var(--accent)', '#3267c8', '#cf4777', '#e6a11b', '#159bb6', '#718096'];

function ImpactRing({rows, denominator, remainingLabel, focused, onSelect}: {
  rows: ImpactRow[]; denominator: number; remainingLabel: string; focused: number | null; onSelect: (index: number) => void;
}) {
  const ring = impactRing(rows, denominator);
  if (!ring) return null;
  const label = rows.length > 3 ? 'Primi 3' : rows.length === 1 ? 'Quota' : 'Totale';
  const percentage = share(ring.leading, denominator);
  return <figure className="impact-ring">
    <div>
      <svg viewBox="0 0 120 120" role="img" aria-label={label + ': ' + percentage}>
        <circle cx="60" cy="60" r="49" stroke="var(--remaining)"/>
        {ring.slices.map(({index, amount, offset}) => {
          const name = index === impactLimit ? 'Altri' : rows[index].name;
          return <circle key={index} cx="60" cy="60" r="49" pathLength="100"
            className={focused === index ? 'is-active' : undefined}
            stroke={sliceColors[index]} strokeDasharray={amount / denominator * 100 + ' 100'}
            transform={`rotate(${offset / denominator * 360 - 90} 60 60)`}
            onClick={() => onSelect(index)}>
            <title>{`${name} · ${money(amount)} · ${share(amount, denominator)}`}</title>
          </circle>;
        })}
      </svg>
      <span aria-hidden="true"><strong>{percentage}</strong>{label}</span>
    </div>
    {ring.remaining > 0 && <figcaption>{remainingLabel} · {share(ring.remaining, denominator)}</figcaption>}
  </figure>;
}

const initialCard = {all: false, filters: false, query: '', ids: [] as number[], detail: null as number | null};
type CardState = typeof initialCard;

function ImpactCard({group, periods, returnTo, category, comparison, state, update}: CardProps & {
  category: boolean; state: CardState; update: (patch: Partial<CardState>) => void;
}) {
  const {kind, rows, total, base, excluded} = group;
  const card = useRef<HTMLElement>(null);
  const expanded = useContext(ChartExpanded);
  const [focused, setFocused] = useState<number | null>(null);
  const {all, filters, query, ids, detail} = state;
  const matches = rows.filter(row => row.name.toLowerCase().includes(query.trim().toLowerCase()));
  const selected = ids.length ? rows.filter(row => ids.includes(row.id)) : matches;
  const visible = all ? selected : selected.slice(0, impactLimit);
  const others = selected.slice(impactLimit);
  const denominator = category ? total : base;
  const income = kind === 'customers';
  const subject = income ? 'entrate' : 'spese';
  const filtered = Boolean(ids.length || query);
  const title = names[kind];
  const comparisonLabel = range(comparison);
  const countLabel = rows.length === 1 ? singular[kind] : title.toLowerCase();

  function selectSlice(index: number) {
    const button = card.current?.querySelectorAll<HTMLButtonElement>('.impact-entry > button, .impact-other')[index];
    button?.focus({preventScroll: true});
    button?.scrollIntoView({block: expanded ? 'nearest' : 'center'});
  }

  function focusSlice(index: number) {
    if (!expanded) return;
    return {
      onFocus: () => setFocused(index),
      onBlur: () => setFocused(null),
      style: {outlineColor: sliceColors[index]},
    };
  }

  function line(label: string, amount: number, previous: number, index: number, grouped = false) {
    const delta = percentageChange(amount, previous);
    const tone = !delta ? '' : (delta > 0) === income ? 'is-positive' : 'is-negative';
    const quota = share(amount, denominator);
    const change = delta === null ? (expanded ? 'n.d.' : '—') : (delta > 0 ? '+' : '') + percent.format(delta) + '%';
    return <>
      <span className="impact-pair">
        <strong>{expanded && !grouped && <span>{index + 1}. </span>}{label}</strong>
        <b>{expanded ? money(amount) : quota}</b>
      </span>
      <span className="impact-track"><i style={{background: sliceColors[Math.min(index, impactLimit)], width: denominator ? Math.max(0, Math.min(100, amount / denominator * 100)) + '%' : 0}}/></span>
      <span className="impact-pair">
        <span>{expanded ? <>Quota {category ? 'categoria' : subject} <b>{quota}</b></> : money(amount)}</span>
        <span title={comparisonLabel + ' · ' + money(previous)}>
          {expanded && 'Variazione '}<span className={tone}>{change}</span>
        </span>
      </span>
    </>;
  }

  return <article ref={card} className={'card impact-card ' + kind}>
    <h3>{title}</h3>
    <div className="impact-summary">
      <strong>{money(total)}</strong>
      <span>{base ? share(total, base) + ' delle ' + subject + ' · ' : ''}{rows.length} {countLabel}</span>
    </div>
    <ImpactRing rows={selected} denominator={denominator} onSelect={selectSlice} focused={focused}
      remainingLabel={category ? 'Resto della categoria' : 'Restanti ' + subject}/>
    <div>
      {kind === 'employees' && <small>Netto e compensi extra registrati in busta paga.</small>}
      {rows.length > 0 ? <>
        <div className="impact-pair">
          <small>{expanded ? 'Classifica per importo' : category ? 'Quota della categoria' : 'Quota delle ' + subject}</small>
          <button type="button" className="impact-action" aria-expanded={filters} onClick={() => {
            if (filters && ids.length) update({query: ''});
            update({filters: !filters});
          }}>
            {filters ? 'Fine' : 'Filtra'}{ids.length ? ` (${ids.length})` : ''}
          </button>
        </div>
        {filters && <div className="impact-filter">
          <input type="search" aria-label={'Cerca ' + title} placeholder="Cerca per nome" value={query} onChange={event => update({query: event.target.value})}/>
          {!!ids.length && <small>La ricerca filtra i nomi disponibili. Il grafico mostra tutti i nomi selezionati.</small>}
          {!matches.length && <small>Nessun nome trovato.</small>}
          <div>{matches.map(row => <label key={row.id}>
            <input type="checkbox" checked={ids.includes(row.id)} onChange={event =>
              update({ids: event.target.checked ? [...ids, row.id] : ids.filter(id => id !== row.id)})}/>
            {row.name}
          </label>)}</div>
        </div>}
        {filtered && <div className="impact-pair">
          <small>{query && !ids.length ? '“' + query + '” · ' : ''}{selected.length} {selected.length === 1 ? 'risultato' : 'risultati'} · {money(sum(selected))}</small>
          <button className="impact-action" type="button" onClick={() => {update({query: '', ids: []});}}>Azzera</button>
        </div>}
        {visible.map((row, index) => <div className="impact-entry" key={row.id}>
          <button type="button" {...focusSlice(Math.min(index, impactLimit))} aria-expanded={detail === row.id} onClick={() => update({detail: detail === row.id ? null : row.id})}>
            {line(row.name, row.total, row.previous, index)}
          </button>
          {detail === row.id && <Detail {...{row, periods, returnTo, group, comparison}}/>}
        </div>)}
        {!all && others.length > 0 && <button className="impact-other" type="button" {...focusSlice(impactLimit)} onClick={() => update({all: true})}>
          {line('Altri (' + others.length + ')', sum(others), others.reduce((s, row) => s + row.previous, 0), impactLimit, true)}
        </button>}
        {others.length > 0 && <button className="impact-action" type="button" onClick={() => update({all: !all})}>
          {all ? 'Mostra meno' : `Mostra tutti (${selected.length})`}
        </button>}
      </> : <p className="impact-note">Nessun movimento associato nel periodo.</p>}
      {excluded.length > 0 && <div className="impact-excluded">
        <strong>Fuori classifica</strong>
        {excluded.map(item => <div key={item.label} className="impact-pair"><span>{item.label}</span><b>{money(item.amount)}</b></div>)}
      </div>}
    </div>
  </article>;
}

export default function ReportImpact({groups, periods, comparison, returnTo}: Props) {
  const [active, setActive] = useState(groups[0].kind);
  const [direction, setDirection] = useState<'forward' | 'backward'>();
  const activeIndex = groups.findIndex(group => group.kind === active);
  const [category, setCategory] = useState(false);
  const [cards, setCards] = useState<Partial<Record<ImpactGroup['kind'], CardState>>>({});
  const slides = useMemo(() => slideOrder.filter(kind => groups.some(group => group.kind === kind)), [groups]);
  const current = useContext(ChartViewer)?.active;
  const expanded = groups.find(group => group.kind === current);
  useEffect(() => {
    if (expanded) setActive(expanded.kind);
  }, [expanded]);

  return <ExpandableChart chart={slides} className="report-impact" slideClassName="report-impact" aria-label="Incidenza economica">
    <div className="impact-heading">
      <h2>{expanded ? titles[expanded.kind] : 'Incidenza economica'}
        {expanded && <small>Variazione rispetto a {range(comparison)}</small>}
      </h2>
      <div className="trend-mode-toggle report-sliding-toggle" role="group" aria-label="Base percentuale">
        <button type="button" className={`trend-mode-button${!category ? ' is-active' : ''}`} aria-pressed={!category} onClick={() => setCategory(false)}>Sul totale</button>
        <button type="button" className={`trend-mode-button${category ? ' is-active' : ''}`} aria-pressed={category} onClick={() => setCategory(true)}>Sulla categoria</button>
      </div>
    </div>
    {!expanded && <>
      <p>{range(periods)} · Variazione rispetto a {range(comparison)}. Il trattino indica che manca una base di confronto. Seleziona un nome per vedere i movimenti.</p>
      <div className="trend-mode-toggle report-sliding-toggle segmented-switch impact-tabs" role="group" aria-label="Anagrafiche">
        {groups.map(({kind}, index) => <button key={kind} type="button" className={`trend-mode-button${kind === active ? ' is-active' : ''}`} aria-pressed={kind === active} onClick={() => {
          if (kind === active) return;
          setDirection(index > activeIndex ? 'forward' : 'backward');
          setActive(kind);
        }}>{names[kind]}</button>)}
      </div>
    </>}
    <div className="impact-grid" data-direction={expanded ? undefined : direction}>
      {(expanded ? [expanded] : groups).map(group => <div key={group.kind} className={expanded || active === group.kind ? 'is-active' : ''}
        onClickCapture={() => setActive(group.kind)} onFocusCapture={() => setActive(group.kind)}>
        <ImpactCard {...{group, periods, returnTo, category, comparison}} state={cards[group.kind] ?? initialCard}
          update={patch => setCards(prev => ({...prev, [group.kind]: {...initialCard, ...prev[group.kind], ...patch}}))}/>
      </div>)}
    </div>
  </ExpandableChart>;
}
