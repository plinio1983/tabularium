"use client";
import {useTranslations, useLocale} from 'next-intl';

import ExpandableChart, {ChartExpanded, ChartTitle} from './ExpandableChart';
import {shortMonthName, compactEuroFor, euro, monthName} from '@/lib/money';
import InfoHint from '@/components/InfoHint';
import {ChannelFilterButton, useChannelFilter} from './ReportChannelFilter';
import {useContext, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {useRecentChartScroll} from '@/lib/hooks/use-recent-chart-scroll';
import Link from 'next/link';
import {reportChartMonthHref, type ReportChartPeriod} from '@/lib/report-analysis';
import {
  buildIncomeChannelComparisonSeries,
  filterIncomeChannelBuckets,
  incomeChannelComparisonDomain,
  type IncomeChannelComparisonSeries,
  type IncomeChannelTrendData,
  type IncomeChannelTrendMonth
} from '@/lib/income-channel-trend';

type View = 'total' | 'channels';
type Period = 'year' | 'q1' | 'q2' | 'q3' | 'q4';
type ComparisonMode = 'index' | 'amount';

const colors = ['#2563eb', '#16a34a', '#f59e0b', '#dc2626', '#7c3aed', '#0f766e', '#db2777', '#64748b', '#0891b2', '#9333ea'];


function rangeHref(from: string, to: string, channel?: string) {
  const params = new URLSearchParams({creditDateFrom: from, creditDateTo: to, view: 'andamento'});
  if (channel) params.set('salesChannel', channel);
  return `/incomes?${params.toString()}`;
}

function ChannelComparisonPlot({buckets, series, channelColors, monthlyBuckets, mode, selectedIndex, highlighted, onHover, onTogglePin}: {
  buckets: IncomeChannelTrendMonth[];
  series: IncomeChannelComparisonSeries[];
  channelColors: Map<number, string>;
  monthlyBuckets: boolean;
  mode: ComparisonMode;
  selectedIndex: number | null;
  highlighted: number | null;
  onHover: (index: number) => void;
  onTogglePin: (index: number) => void;
}) {
  const t = useTranslations('analytics');
  const locale = useLocale();
  const money = new Intl.NumberFormat(locale, {style: 'currency', currency: 'EUR', maximumFractionDigits: 0});
  const scrollRef = useRef<HTMLDivElement>(null);
  const expanded = useContext(ChartExpanded);
  const [size, setSize] = useState({width: 0, height: 240});
  useLayoutEffect(() => {
    if (!scrollRef.current) return;
    // The dialog can be rotated. Measure the plot in its own coordinate system.
    const observer = new ResizeObserver(([{contentRect: {width, height}}]) => {
      if (width && height) setSize({width, height});
    });
    observer.observe(scrollRef.current);
    return () => observer.disconnect();
  }, []);

  const values = series.flatMap(channel => channel.points.flatMap(point => {
    const value = mode === 'amount' ? point.amount : point.indexValue;
    return value === null ? [] : [value];
  }));
  const domain = mode === 'amount'
    ? {min: 0, max: Math.max(...values, 1) * 1.08}
    : incomeChannelComparisonDomain(values, 100);
  const range = Math.max(domain.max - domain.min, 1);
  const ticks = Array.from({length: 5}, (_, index) => domain.min + range * index / 4).reverse();

  const minStep = monthlyBuckets ? (expanded ? 36 : 40) : 108;
  const step = Math.max(minStep, size.width / buckets.length);
  const width = step * buckets.length;
  const bottom = size.height - 32;
  const x = (index: number) => step * (index + .5);
  const y = (value: number) => 16 + (domain.max - value) / range * (bottom - 16);
  const available = new Set(series[0].points.map(point => point.bucketIndex));
  const last = series[0].points.at(-1)?.bucketIndex ?? 0;
  const start = buckets[0]?.from;
  useLayoutEffect(() => {
    const area = scrollRef.current;
    if (area) area.scrollLeft = step * (last + 1) - area.clientWidth;
  }, [step, last, start, size.width]);

  return <>
    <svg width="70" height={size.height} aria-hidden="true">
      {ticks.map(tick => <text key={tick} className="income-channel-comparison-axis-label" x="64" y={y(tick) + 4} textAnchor="end">
        {mode === 'amount' ? compactEuroFor(locale).format(tick) : tick.toFixed(0)}
      </text>)}
    </svg>
    <div ref={scrollRef} className="income-channel-comparison-scroll">
      <svg className="income-channel-comparison-chart" width={width} height={size.height} role="group"
           aria-label={mode === 'amount' ? t('incomeByChannelInEuros') : t('channelTrendsBaseIndex100')}>
        {ticks.map(tick => <line key={tick} className="income-channel-comparison-grid" x1={0} x2={width} y1={y(tick)} y2={y(tick)}/>)}
        {mode === 'index' && <line className="income-channel-comparison-baseline" x1={0} x2={width} y1={y(100)} y2={y(100)}/>}
        {selectedIndex !== null && <line className="income-channel-comparison-crosshair" x1={x(selectedIndex)} x2={x(selectedIndex)} y1={8} y2={bottom}/>}
        {series.map(channel => {
          const points = channel.points.flatMap(point => {
            const value = mode === 'amount' ? point.amount : point.indexValue;
            return value === null ? [] : [{index: point.bucketIndex, value}];
          });
          const path = points.map(({index, value}, i) => `${i ? 'L' : 'M'} ${x(index)} ${y(value)}`).join(' ');
          return <g key={channel.id} className="income-channel-comparison-series"
                    opacity={highlighted === null || highlighted === channel.id ? 1 : .15}>
            <path d={path} fill="none" stroke={channelColors.get(channel.id)}/>
            {points.map(({index, value}) => <circle key={index} cx={x(index)} cy={y(value)}
              r={selectedIndex === index ? 5 : 3} fill={channelColors.get(channel.id)}/>)}
          </g>;
        })}
        {buckets.map((bucket, index) => <g key={bucket.from} opacity={available.has(index) ? 1 : .5}>
          <text className="income-channel-comparison-bucket-label" x={x(index)} y={size.height - 10} textAnchor="middle">{bucket.label}</text>
          {available.has(index) && <rect className="income-channel-comparison-hit" x={step * index} y={0}
            width={step} height={size.height} tabIndex={0} role="button" aria-pressed={selectedIndex === index}
            aria-label={t('showDetailsFor', {v0: bucket.label})} onPointerEnter={event => { if (event.pointerType === 'mouse') onHover(index); }}
            onFocus={() => onHover(index)} onClick={() => onTogglePin(index)}
            onKeyDown={event => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onTogglePin(index);
              }
            }}/>}
        </g>)}
      </svg>
    </div>
  </>;
}

export default function IncomeSalesChannelTrendChart({initialData, availableYears, reportPeriod}: {
  initialData: IncomeChannelTrendData;
  availableYears: number[];
  reportPeriod?: ReportChartPeriod;
}) {
  const t = useTranslations('analytics');
  const locale = useLocale();
  const money = new Intl.NumberFormat(locale, {style: 'currency', currency: 'EUR', maximumFractionDigits: 0});
  const [data, setData] = useState(initialData);
  const filter = useChannelFilter(data.channels);
  const filteredChannelIds = filter.selected;
  const [view, setView] = useState<View>('total');
  const [comparisonMode, setComparisonMode] = useState<ComparisonMode>('amount');
  const [highlighted, setHighlighted] = useState<number | null>(null);
  const [localPeriod, setPeriod] = useState<Period>('year');
  const period: Period = reportPeriod ? (reportPeriod.type === 'year' ? 'year' : `q${reportPeriod.quarter}` as Period) : localPeriod;
  const monthlyBuckets = Boolean(reportPeriod) || period === 'year';
  const detailHref = (from: string, to: string, channel?: string) => reportPeriod ? reportChartMonthHref(from, reportPeriod) : rangeHref(from, to, channel);
  const scrollRef = useRecentChartScroll(`${data.year}-${period}-${view}`);
  const [selectedBucketIndex, setSelectedBucketIndex] = useState<number | null>(null);
  const [pinnedBucketIndex, setPinnedBucketIndex] = useState<number | null>(null);
  useEffect(() => {
    setSelectedBucketIndex(null);
    setPinnedBucketIndex(null);
    setHighlighted(null);
  }, [filteredChannelIds, data.year, period]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const channelColors = useMemo(() => new Map(data.channels.map((channel, index) => [channel.id, colors[index % colors.length]])), [data.channels]);
  const rawBuckets = reportPeriod
    ? data.months
      .filter(bucket => reportPeriod.type === 'year' || Math.ceil(bucket.month / 3) === reportPeriod.quarter)
      .map(bucket => reportPeriod.months && !reportPeriod.months.includes(bucket.month)
        ? {...bucket, total: 0, count: 0, channels: []}
        : bucket)
    : period === 'year' ? data.months : data.quarters[Number(period.slice(1)) - 1]?.weeks ?? [];
  const today = new Date().toISOString().slice(0, 10);
  const currentYear = Number(today.slice(0, 4));
  const periodBuckets = !reportPeriod && data.year === currentYear ? rawBuckets.filter(bucket => bucket.from <= today) : rawBuckets;
  const selectedBuckets = filterIncomeChannelBuckets(periodBuckets, filteredChannelIds);
  const buckets = monthlyBuckets ? selectedBuckets.map(bucket => ({
    ...bucket, label: shortMonthName(bucket.month, locale)
  })) : selectedBuckets;
  const filteredChannels = filteredChannelIds === null ? data.channels : data.channels.filter(channel => filteredChannelIds.has(channel.id));
  const periodTotal = buckets.reduce((sum, bucket) => sum + bucket.total, 0);
  const periodCount = buckets.reduce((sum, bucket) => sum + bucket.count, 0);
  const max = Math.max(...buckets.map(bucket => bucket.total), 1);
  const comparisonSeries = useMemo(() => {
    const series = buildIncomeChannelComparisonSeries(buckets, filteredChannels);
    const completedMonths = reportPeriod?.months;
    if (!completedMonths) return series;
    // Keep the full period on the axis, but only plot completed report months.
    return series.map(channel => ({
      ...channel,
      points: channel.points.filter(point => completedMonths.includes(buckets[point.bucketIndex].month))
    }));
  }, [buckets, filteredChannels, reportPeriod?.months]);
  const leading = comparisonSeries[0];
  const peak = buckets.reduce<(typeof buckets)[number] | null>((best, bucket) => !best || bucket.total > best.total ? bucket : best, null);
  const lastCompletedBucketIndex = buckets.reduce<number | null>((last, bucket, index) =>
    !reportPeriod?.months || reportPeriod.months.includes(bucket.month) ? index : last, null);
  const displayedBucketIndex = selectedBucketIndex ?? lastCompletedBucketIndex;

  const selectedBucket = displayedBucketIndex === null ? null : buckets[displayedBucketIndex];

  async function changeYear(year: number) {
    if (year === data.year || loading) return;
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`/api/incomes/channel-trend?year=${year}`, {cache: 'no-store'});
      if (!response.ok) throw new Error(t('unableToLoadChart'));
      const nextData: IncomeChannelTrendData = await response.json();
      setData(nextData);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('unableToLoadChart'));
    } finally {
      setLoading(false);
    }
  }

  function hoverBucket(index: number) {
    if (pinnedBucketIndex === null) setSelectedBucketIndex(index);
  }

  function togglePinnedBucket(index: number) {
    if (pinnedBucketIndex === index) {
      setPinnedBucketIndex(null);
      setSelectedBucketIndex(null);
      return;
    }
    setPinnedBucketIndex(index);
    setSelectedBucketIndex(index);
  }

  const comparisonHint = comparisonMode === 'index'
    ? t('eachChannelStartsAt100In')
    : t('compareChannelAmountsInEuros');
  const description = !reportPeriod
    ? t('monthlyComparisonOfCollectionsByCredit')
    : reportPeriod.mode === 'fiscal'
      ? t('taxableSalesByInvoiceMonth')
      : t('incomeByInvoiceMonthIncludingOutstanding');

  return <ExpandableChart chart="channels" enabled={!!reportPeriod} id="incassi" className="income-channel-trend-card sales-channel-report dashboard-anchor-section" aria-labelledby="income-channel-trend-title">
    <div className="income-channel-trend-heading">
      <div>
        <ChartTitle><div className="info-title-row">
          <h2 id="income-channel-trend-title">{reportPeriod ? t('incomeChannelTrend') : t('collectionChannelTrend')}</h2>
          <InfoHint compactOnly title={t('salesChannelComparison')}>{description}</InfoHint>
        </div></ChartTitle>
        <p className="muted info-hint-desktop-text">{description}</p>
      </div>
      <div className="income-channel-trend-controls">
        <div className="trend-mode-toggle report-sliding-toggle chart-mode-toggle" role="group" aria-label={t('chartView')}>
          <button type="button" className={`trend-mode-button ${view === 'total' ? 'is-active' : ''}`} aria-pressed={view === 'total'} onClick={() => setView('total')}>{t('total')}</button>
          <button type="button" className={`trend-mode-button ${view === 'channels' ? 'is-active' : ''}`} aria-pressed={view === 'channels'} onClick={() => setView('channels')}>{t('byChannel')}</button>
        </div>
        <ChannelFilterButton filter={filter} disabled={loading}/>
        {!reportPeriod ? <div className="trend-mode-toggle report-sliding-toggle chart-mode-toggle income-channel-period-toggle" role="group" aria-label={t('chartPeriod')}>
          {([['year', t('year')], ['q1', t('q1')], ['q2', t('q2')], ['q3', t('q3')], ['q4', t('q4')]] as const).map(([value, label]) =>
            <button type="button" key={value} className={`trend-mode-button ${period === value ? 'is-active' : ''}`} aria-pressed={period === value} onClick={() => setPeriod(value)}>{label}</button>)}
        </div> : null}
        {availableYears.length > 1 ? <select aria-label={t('chartYear')} value={data.year} disabled={loading} onChange={event => void changeYear(Number(event.currentTarget.value))}>
          {availableYears.map(year => <option value={year} key={year}>{year}</option>)}
        </select> : null}
      </div>
    </div>

    <div className="income-channel-trend-kpis">
      <div><span>{t('periodTotal')}</span><strong>{money.format(periodTotal)}</strong></div>
      <div><span>{reportPeriod ? t('incomeEntries') : t('collections')}</span><strong>{periodCount}</strong></div>
      <div><span>{t('leadingChannel')}</span><strong>{leading ? `${leading.icon ?? '•'} ${leading.name}` : '—'}</strong></div>
      <div><span>{monthlyBuckets ? t('bestMonth') : t('bestWeek')}</span><strong>{peak && peak.total > 0 ? `${peak.label} · ${money.format(peak.total)}` : '—'}</strong></div>
    </div>

    {error ? <p className="inline-warning">{error}</p> : null}
    {view === 'channels' ? <>
      <div className="income-channel-comparison-toolbar">
        <div className="info-label-row">
        <div className="trend-mode-toggle report-sliding-toggle segmented-switch income-channel-comparison-mode" role="group" aria-label={t('channelComparisonUnit')}>
          <button type="button" className={`trend-mode-button ${comparisonMode === 'amount' ? 'is-active' : ''}`} aria-pressed={comparisonMode === 'amount'} onClick={() => setComparisonMode('amount')}>{t('amounts')}</button>
          <button type="button" className={`trend-mode-button ${comparisonMode === 'index' ? 'is-active' : ''}`} aria-pressed={comparisonMode === 'index'} onClick={() => setComparisonMode('index')}>{t('index100')}</button>
        </div>
        <InfoHint compactOnly title={t('salesChannelComparison')}>{comparisonHint} {t('selectAnIntervalToPinIts')}</InfoHint></div>
        <p className="muted info-hint-desktop-text">{comparisonHint}</p>
      </div>
      <div className={loading ? 'income-channel-comparison-wrap is-loading' : 'income-channel-comparison-wrap'}>
        {comparisonSeries.length ? <ChannelComparisonPlot buckets={buckets} series={comparisonSeries} channelColors={channelColors} monthlyBuckets={monthlyBuckets} mode={comparisonMode}
          selectedIndex={displayedBucketIndex} highlighted={highlighted} onHover={hoverBucket} onTogglePin={togglePinnedBucket}/> : <p className="muted income-channel-comparison-empty">{t('selectAtLeastOneChannelAvailable')}</p>}
      </div>
      {selectedBucket && comparisonSeries.length > 0 && <div className="income-channel-comparison-legend" role="group" aria-label={t('highlightAChannel')}>
        <div className="income-channel-comparison-detail-period" aria-live="polite">
          <strong>{monthlyBuckets ? monthName(selectedBucket.month, locale) : selectedBucket.label} {data.year}</strong>
          <strong>{euro(selectedBucket.total, locale)}</strong>
        </div>
        {comparisonSeries.map(channel => {
          const point = channel.points.find(item => item.bucketIndex === displayedBucketIndex);
          if (!point) return null;
          const share = selectedBucket.total ? point.amount / selectedBucket.total * 100 : 0;
          const active = highlighted === channel.id;
          return <button key={channel.id} type="button" aria-pressed={active} className={active ? 'is-active' : ''}
                         onClick={() => setHighlighted(active ? null : channel.id)}>
            <span style={{background: channelColors.get(channel.id)}} aria-hidden="true"/>
            <strong>{channel.icon} {channel.name}</strong>
            <b>{euro(point.amount, locale)}</b>
            <small>{comparisonMode === 'index' ? t('index', {v0: point.indexValue?.toLocaleString(locale, {maximumFractionDigits: 1}) ?? '—'})
              : `${share.toLocaleString(locale, {minimumFractionDigits: 1, maximumFractionDigits: 1})}%`}</small>
          </button>;
        })}
      </div>}
    </> : <div ref={scrollRef} className={`income-channel-trend-scroll ${loading ? 'is-loading' : ''}`}>
      <div className={`income-channel-trend-plot ${monthlyBuckets ? '' : 'is-quarter'} ${reportPeriod?.type === 'quarter' ? 'is-report-quarter' : ''}`} role="img" aria-label={t('incomeTrend', {v0: data.year, v1: period === 'year' ? t('yearLower') : period})}>
        {buckets.map(bucket => <div className="income-channel-month" key={bucket.from}>
          <strong className="income-channel-month-value">{money.format(bucket.total)}</strong>
          <div className="income-channel-bar-stage">{bucket.total > 0 ? <Link href={detailHref(bucket.from, bucket.to)} className="income-channel-stacked-bar income-channel-total-stacked" style={{height: `${bucket.total / max * 100}%`}} aria-label={`${bucket.label}: ${money.format(bucket.total)}`}>
            {filteredChannels.map(channel => {
              const amount = bucket.channels.find(item => item.id === channel.id)?.total ?? 0;
              if (amount <= 0) return null;
              const share = amount / bucket.total * 100;
              const label = `${channel.name}: ${money.format(amount)} · ${share.toFixed(1)}%`;
              return <span key={channel.id} className="income-channel-stack-segment" style={{height: `${share}%`, background: channelColors.get(channel.id)}} title={label} aria-label={label}/>;
            })}
          </Link> : null}</div>
          <span>{bucket.label}</span><small>{bucket.count} {t('txns')}</small>
        </div>)}
      </div>
    </div>}
      {view === 'total' && <div className="income-channel-trend-legend income-channel-basic-legend" role="list" aria-label={t('salesChannelLegend')}>
        {comparisonSeries.map(channel => <div key={channel.id} role="listitem">
          <span style={{background: channelColors.get(channel.id)}} aria-hidden="true"/>
          <strong>{channel.icon ?? '•'} {channel.name}</strong>
          <div className="income-channel-item-values">
            <span className="income-trend-money">{money.format(channel.total)}</span>
          </div>
          <span className="income-trend-percent">{channel.share.toFixed(1)}%</span>
        </div>)}
      </div>}
  </ExpandableChart>;
}
