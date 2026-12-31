'use client';

import {shortMonthName} from '@/lib/money';
import {useLocale, useTranslations} from 'next-intl';
import ExpandableChart, {ChartExpanded} from './ExpandableChart';
import {impactLimit, impactRing} from '@/lib/impact-ring';
import {ChartViewer, titles} from './ReportChartViewer';
import {type CSSProperties, useContext, useEffect, useMemo, useRef, useState} from 'react';
import {percentageChange, type MonthPeriod} from '@/lib/month-comparison';
import type {ImpactGroup, ImpactKind, ImpactRow} from '@/lib/report-impact';

type Props = {groups: ImpactGroup[]; periods: MonthPeriod[]; comparison: MonthPeriod[]; returnTo: string};
const slideOrder: ImpactKind[] = ['suppliers', 'customers', 'employees'];
const singular = {suppliers: 'supplier', employees: 'employee', customers: 'customerSingular'} as const;
const sum = (rows: ImpactRow[]) => rows.reduce((total, row) => total + row.total, 0);

function useImpactFormats() {
  const locale = useLocale();
  const months = Array.from({length: 12}, (_, i) => shortMonthName(i + 1, locale));
  const currency = new Intl.NumberFormat(locale, {style: 'currency', currency: 'EUR'});
  const percent = new Intl.NumberFormat(locale, {maximumFractionDigits: 1});
  const money = (cents: number) => currency.format(cents / 100);
  const share = (amount: number, base: number) => base ? percent.format(amount / base * 100) + '%' : '—';


  function range(periods: MonthPeriod[]) {
    const first = periods[0], last = periods[periods.length - 1];
    return months[first.month - 1] + (periods.length > 1 ? ' – ' + months[last.month - 1] : '') + ' ' + first.year;
  }
  return {months, money, share, percent, range};
}

type CardProps = Pick<Props, 'periods' | 'returnTo' | 'comparison'> & {group: ImpactGroup};
function Detail({row, periods, returnTo, group, comparison}: CardProps & {row: ImpactRow}) {
  const {months, money, range} = useImpactFormats();
  const t = useTranslations('analytics');
  const monthly = periods.map(({month}) => ({
    month, amount: row.movements.reduce((total, item) => total + (item.month === month ? item.amount : 0), 0),
  }));
  const max = Math.max(1, ...monthly.map(m => m.amount));
  const payroll = group.kind === 'employees';
  return <div className="impact-detail">
    <p>{range(comparison)} <b>{money(row.previous)}</b></p>
    {payroll && <>
      <p>{t('net')} <b>{money(row.net)}</b></p>
      <p>{t('extraPay')} <b>{money(row.extra)}</b></p>
      <p>{t('monthlyAverage')} <b>{money(row.total / periods.length)}</b></p>
    </>}
    {periods.length > 1 && <div className="impact-months" aria-label={t('monthlyTrendLabel')}>
      {monthly.map(({month, amount}) => <div key={month}>
        <span>{months[month - 1]}</span><div className="impact-track"><i style={{width: amount / max * 100 + '%'}}/></div>
        <span>{money(amount)}</span>
      </div>)}
    </div>}
    <strong>{payroll ? t('payslips') : t('transactionList')} ({row.movements.length})</strong>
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
  const {money, share} = useImpactFormats();
  const t = useTranslations('analytics');
  const ring = impactRing(rows, denominator);
  if (!ring) return null;
  const label = rows.length > 3 ? t('top3') : rows.length === 1 ? t('share') : t('total');
  const percentage = share(ring.leading, denominator);
  return <figure className="impact-ring">
    <div>
      <svg viewBox="0 0 120 120" role="img" aria-label={label + ': ' + percentage}>
        <circle cx="60" cy="60" r="49" stroke="var(--remaining)"/>
        {ring.slices.map(({index, amount, offset}) => {
          const name = index === impactLimit ? t('others') : rows[index].name;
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
  const {money, share, percent, range} = useImpactFormats();
  const t = useTranslations('analytics');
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
  const subject = income ? t('incomeLower') : t('expensesLower');
  const filtered = Boolean(ids.length || query);
  const title = t(kind);
  const comparisonLabel = range(comparison);
  const countLabel = rows.length === 1 ? t(singular[kind]) : title.toLowerCase();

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
    const change = delta === null ? (expanded ? t('nA') : '—') : (delta > 0 ? '+' : '') + percent.format(delta) + '%';
    return <>
      <span className="impact-pair">
        <strong>{expanded && !grouped && <span>{index + 1}. </span>}{label}</strong>
        <b>{expanded ? money(amount) : quota}</b>
      </span>
      <span className="impact-track"><i style={{background: sliceColors[Math.min(index, impactLimit)], width: denominator ? Math.max(0, Math.min(100, amount / denominator * 100)) + '%' : 0}}/></span>
      <span className="impact-pair">
        <span>{expanded ? <>{t('share')} {category ? t('category') : subject} <b>{quota}</b></> : money(amount)}</span>
        <span title={comparisonLabel + ' · ' + money(previous)}>
          {expanded && t('change')}<span className={tone}>{change}</span>
        </span>
      </span>
    </>;
  }

  return <article ref={card} className={'card impact-card ' + kind}>
    <h3>{title}</h3>
    <div className="impact-summary">
      <strong>{money(total)}</strong>
      <span>{base ? share(total, base) + t('shareSeparator') + subject + ' · ' : ''}{rows.length} {countLabel}</span>
    </div>
    <ImpactRing rows={selected} denominator={denominator} onSelect={selectSlice} focused={focused}
      remainingLabel={category ? t('restOfCategory') : t('remaining') + subject}/>
    <div>
      {kind === 'employees' && <small>{t('netAndExtraPayRecordedOn')}</small>}
      {rows.length > 0 ? <>
        <div className="impact-pair">
          <small>{expanded ? t('rankingByAmount') : category ? t('shareOfCategory') : t('shareOf') + subject}</small>
          <button type="button" className="impact-action" aria-expanded={filters} onClick={() => {
            if (filters && ids.length) update({query: ''});
            update({filters: !filters});
          }}>
            {filters ? t('done') : t('filter')}{ids.length ? ` (${ids.length})` : ''}
          </button>
        </div>
        {filters && <div className="impact-filter">
          <input type="search" aria-label={t('search') + title} placeholder={t('searchByName')} value={query} onChange={event => update({query: event.target.value})}/>
          {!!ids.length && <small>{t('searchFiltersTheAvailableNamesThe')}</small>}
          {!matches.length && <small>{t('noNamesFound')}</small>}
          <div>{matches.map(row => <label key={row.id}>
            <input type="checkbox" checked={ids.includes(row.id)} onChange={event =>
              update({ids: event.target.checked ? [...ids, row.id] : ids.filter(id => id !== row.id)})}/>
            {row.name}
          </label>)}</div>
        </div>}
        {filtered && <div className="impact-pair">
          <small>{query && !ids.length ? '“' + query + '” · ' : ''}{selected.length} {selected.length === 1 ? t('result') : t('results')} · {money(sum(selected))}</small>
          <button className="impact-action" type="button" onClick={() => {update({query: '', ids: []});}}>{t('reset')}</button>
        </div>}
        {visible.map((row, index) => <div className="impact-entry" key={row.id}>
          <button type="button" {...focusSlice(Math.min(index, impactLimit))} aria-expanded={detail === row.id} onClick={() => update({detail: detail === row.id ? null : row.id})}>
            {line(row.name, row.total, row.previous, index)}
          </button>
          {detail === row.id && <Detail {...{row, periods, returnTo, group, comparison}}/>}
        </div>)}
        {!all && others.length > 0 && <button className="impact-other" type="button" {...focusSlice(impactLimit)} onClick={() => update({all: true})}>
          {line(t('othersCount') + others.length + ')', sum(others), others.reduce((s, row) => s + row.previous, 0), impactLimit, true)}
        </button>}
        {others.length > 0 && <button className="impact-action" type="button" onClick={() => update({all: !all})}>
          {all ? t('showLess') : t('showAll', {v0: selected.length})}
        </button>}
      </> : <p className="impact-note">{t('noAssociatedTransactionsInThisPeriod')}</p>}
      {excluded.length > 0 && <div className="impact-excluded">
        <strong>{t('unranked')}</strong>
        {excluded.map(item => <div key={item.label} className="impact-pair"><span>{t(item.label)}</span><b>{money(item.amount)}</b></div>)}
      </div>}
    </div>
  </article>;
}

export default function ReportImpact({groups, periods, comparison, returnTo}: Props) {
  const {range} = useImpactFormats();
  const t = useTranslations('analytics');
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

  return <ExpandableChart chart={slides} className="report-impact" slideClassName="report-impact" aria-label={t('financialImpact')}>
    <div className="impact-heading">
      <h2>{expanded ? t(titles[expanded.kind]) : t('financialImpact')}
        {expanded && <small>{t('changeComparedWith')} {range(comparison)}</small>}
      </h2>
      <div className="trend-mode-toggle report-sliding-toggle" role="group" aria-label={t('percentageBasis')}>
        <button type="button" className={`trend-mode-button${!category ? ' is-active' : ''}`} aria-pressed={!category} onClick={() => setCategory(false)}>{t('ofTotal')}</button>
        <button type="button" className={`trend-mode-button${category ? ' is-active' : ''}`} aria-pressed={category} onClick={() => setCategory(true)}>{t('ofCategory')}</button>
      </div>
    </div>
    {!expanded && <>
      <p>{range(periods)} {t('comparisonSeparator')} {range(comparison)}. {t('comparisonHint')}</p>
      <div className="trend-mode-toggle report-sliding-toggle segmented-switch impact-tabs" role="group" aria-label={t('contacts')}
        style={{'--switch-count': groups.length, '--switch-position': activeIndex} as CSSProperties}>
        {groups.map(({kind}, index) => <button key={kind} type="button" className={`trend-mode-button${kind === active ? ' is-active' : ''}`} aria-pressed={kind === active} onClick={() => {
          if (kind === active) return;
          setDirection(index > activeIndex ? 'forward' : 'backward');
          setActive(kind);
        }}>{t(kind)}</button>)}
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
