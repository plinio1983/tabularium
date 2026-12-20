"use client";

import InfoHint from '@/components/InfoHint';
import IncomeChannelFilterModal from '@/components/IncomeChannelFilterModal';
import {useMemo, useState} from 'react';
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
const compactMoney = new Intl.NumberFormat('it-IT', {style: 'currency', currency: 'EUR', notation: 'compact', maximumFractionDigits: 1});
const money = new Intl.NumberFormat('it-IT', {style: 'currency', currency: 'EUR', maximumFractionDigits: 0});

function rangeHref(from: string, to: string, channel?: string) {
  const params = new URLSearchParams({creditDateFrom: from, creditDateTo: to, view: 'andamento'});
  if (channel) params.set('salesChannel', channel);
  return `/incomes?${params.toString()}`;
}

function ChannelComparisonPlot({buckets, series, channelColors, mode, selectedIndex, onHover, onTogglePin}: {
  buckets: IncomeChannelTrendMonth[];
  series: IncomeChannelComparisonSeries[];
  channelColors: Map<number, string>;
  mode: ComparisonMode;
  selectedIndex: number | null;
  onHover: (index: number) => void;
  onTogglePin: (index: number) => void;
}) {
  const scrollRef = useRecentChartScroll(`${buckets[0]?.from}-${buckets.at(-1)?.to}`);
  const values = series.flatMap(channel => channel.points.flatMap(point => {
    const value = mode === 'amount' ? point.amount : point.indexValue;
    return value === null ? [] : [value];
  }));
  const domain = mode === 'amount'
    ? {min: 0, max: Math.max(...values, 1) * 1.08}
    : incomeChannelComparisonDomain(values, 100);
  const range = Math.max(domain.max - domain.min, 1);
  const ticks = Array.from({length: 5}, (_, index) => domain.min + range * index / 4).reverse();

  function renderRow(row: IncomeChannelTrendMonth[], start: number, mobile: boolean) {
    const width = mobile ? 360 : Math.max(920, row.length * 76);
    const height = mobile ? 186 : 330;
    const left = mobile ? 74 : 72;
    const right = mobile ? 28 : 24;
    const top = mobile ? 16 : 24;
    const bottom = mobile ? 34 : 48;
    const plotWidth = width - left - right;
    const plotHeight = height - top - bottom;
    const x = (index: number) => row.length <= 1 ? left + plotWidth / 2 : left + index / (row.length - 1) * plotWidth;
    const y = (value: number) => top + (domain.max - value) / range * plotHeight;
    const selectedX = selectedIndex !== null && selectedIndex >= start && selectedIndex < start + row.length
      ? x(selectedIndex - start) : null;

    return <svg key={start} className={`income-channel-comparison-chart ${mobile ? 'hidden-desktop' : 'hidden-mobile'}`}
         viewBox={`0 0 ${width} ${height}`} style={{minWidth: mobile ? 0 : width}} role="img"
         aria-label={`Confronto degli incassi per canale, ${mode === 'amount' ? 'importi in euro' : 'indice base 100'}`}>
      {ticks.map(tick => <g key={tick}>
        <line className="income-channel-comparison-grid" x1={left} x2={width - right} y1={y(tick)} y2={y(tick)}/>
        <text className="income-channel-comparison-axis-label" x={left - 10} y={y(tick) + 4} textAnchor="end">
          {mode === 'amount' ? (mobile ? compactMoney : money).format(tick) : tick.toFixed(0)}
        </text>
      </g>)}
      {mode === 'index' && domain.min <= 100 && domain.max >= 100
        ? <line className="income-channel-comparison-baseline" x1={left} x2={width - right} y1={y(100)} y2={y(100)}/>
        : null}
      {row.map((bucket, index) => <text key={bucket.from} className="income-channel-comparison-bucket-label" x={x(index)} y={height - 18} textAnchor="middle">{bucket.label}</text>)}
      {series.map(channel => {
        const points = channel.points.flatMap(point => {
          if (point.bucketIndex < start || point.bucketIndex >= start + row.length) return [];
          const value = mode === 'amount' ? point.amount : point.indexValue;
          return value === null ? [] : [{...point, value}];
        });
        const path = points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${x(point.bucketIndex - start)} ${y(point.value)}`).join(' ');
        return <g key={channel.id} className="income-channel-comparison-series">
          <path d={path} fill="none" stroke={channelColors.get(channel.id)} vectorEffect="non-scaling-stroke"/>
          {points.map(point => <circle key={point.bucketIndex} cx={x(point.bucketIndex - start)} cy={y(point.value)} r={selectedIndex === point.bucketIndex ? 4.5 : 3} fill={channelColors.get(channel.id)}/>) }
        </g>;
      })}
      {selectedX !== null ? <line className="income-channel-comparison-crosshair" x1={selectedX} x2={selectedX} y1={top} y2={height - bottom}/> : null}
      {row.map((bucket, index) => {
        const bandWidth = plotWidth / Math.max(row.length - 1, 1);
        const hitX = Math.max(left, x(index) - bandWidth / 2);
        return <rect key={`hit-${bucket.from}`} className="income-channel-comparison-hit" x={hitX} y={top}
                     width={Math.min(bandWidth, width - right - hitX)} height={plotHeight} tabIndex={0} role="button"
                     aria-label={`Mostra dettaglio ${bucket.label}`} onMouseEnter={() => onHover(start + index)}
                     onFocus={() => onHover(start + index)} onClick={() => onTogglePin(start + index)}/>;
      })}
    </svg>;
  }

  return <div ref={scrollRef} className="income-channel-comparison-scroll">
    {renderRow(buckets, 0, false)}
    {Array.from({length: Math.ceil(buckets.length / 3)}, (_, index) => {
      const start = index * 3;
      return renderRow(buckets.slice(start, start + 3), start, true);
    })}
  </div>;
}

export default function IncomeSalesChannelTrendChart({initialData, availableYears, reportPeriod}: {
  initialData: IncomeChannelTrendData;
  availableYears: number[];
  reportPeriod?: ReportChartPeriod;
}) {
  const [data, setData] = useState(initialData);
  const [filteredChannelIds, setFilteredChannelIds] = useState<Set<number> | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [view, setView] = useState<View>('total');
  const [comparisonMode, setComparisonMode] = useState<ComparisonMode>('index');
  const [localPeriod, setPeriod] = useState<Period>('year');
  const period: Period = reportPeriod ? (reportPeriod.type === 'year' ? 'year' : `q${reportPeriod.quarter}` as Period) : localPeriod;
  const monthlyBuckets = Boolean(reportPeriod) || period === 'year';
  const detailHref = (from: string, to: string, channel?: string) => reportPeriod ? reportChartMonthHref(from, reportPeriod) : rangeHref(from, to, channel);
  const scrollRef = useRecentChartScroll(`${data.year}-${period}-${view}`);
  const [selectedBucketIndex, setSelectedBucketIndex] = useState<number | null>(null);
  const [pinnedBucketIndex, setPinnedBucketIndex] = useState<number | null>(null);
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
  const buckets = filterIncomeChannelBuckets(periodBuckets, filteredChannelIds);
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

  async function changeYear(year: number) {
    if (year === data.year || loading) return;
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`/api/incomes/channel-trend?year=${year}`, {cache: 'no-store'});
      if (!response.ok) throw new Error('Impossibile caricare il grafico.');
      const nextData: IncomeChannelTrendData = await response.json();
      setData(nextData);
      setSelectedBucketIndex(null);
      setPinnedBucketIndex(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Impossibile caricare il grafico.');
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

  return <section id="incassi" className="income-channel-trend-card sales-channel-report dashboard-anchor-section" aria-labelledby="income-channel-trend-title">
    <div className="income-channel-trend-heading">
      <div><div className="info-title-row"><h2 id="income-channel-trend-title">Andamento incassi per canale di vendita</h2><InfoHint compactOnly title="Confronto dei canali di vendita">{reportPeriod ? (reportPeriod.mode === 'fiscal' ? 'Entrate fiscali per mese di fatturazione.' : 'Accrediti effettivi per mese, coerenti con il totale del report.') : 'Confronto mensile degli incassi registrati per data di accredito.'}</InfoHint></div><p className="muted info-hint-desktop-text">{reportPeriod ? (reportPeriod.mode === 'fiscal' ? 'Entrate fiscali per mese di fatturazione.' : 'Accrediti effettivi per mese, coerenti con il totale del report.') : 'Confronto mensile degli incassi registrati per data di accredito.'}</p></div>
      <div className="income-channel-trend-controls">
        <div className="trend-mode-toggle report-sliding-toggle chart-mode-toggle" role="group" aria-label="Visualizzazione grafico">
          <button type="button" className={`trend-mode-button ${view === 'total' ? 'is-active' : ''}`} aria-pressed={view === 'total'} onClick={() => setView('total')}>Totale</button>
          <button type="button" className={`trend-mode-button ${view === 'channels' ? 'is-active' : ''}`} aria-pressed={view === 'channels'} onClick={() => setView('channels')}>Per canale</button>
        </div>
        <button type="button" className={`btn btn-default btn-lg income-channel-filter-trigger${filteredChannelIds !== null ? ' is-filtered' : ''}`} aria-haspopup="dialog" aria-expanded={filterOpen} onClick={() => setFilterOpen(true)} disabled={loading}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M7 12h10M10 17h4"/></svg>
          <span>Filtra canali</span>
          <span className="income-channel-filter-badge">{filteredChannelIds === null ? 'Tutti' : `${data.channels.filter(channel => filteredChannelIds.has(channel.id)).length}/${data.channels.length}`}</span>
        </button>
        {!reportPeriod ? <div className="trend-mode-toggle report-sliding-toggle chart-mode-toggle income-channel-period-toggle" role="group" aria-label="Periodo grafico">
          {([['year', 'Anno'], ['q1', 'Tri 1'], ['q2', 'Tri 2'], ['q3', 'Tri 3'], ['q4', 'Tri 4']] as const).map(([value, label]) =>
            <button type="button" key={value} className={`trend-mode-button ${period === value ? 'is-active' : ''}`} aria-pressed={period === value} onClick={() => {setPeriod(value); setSelectedBucketIndex(null); setPinnedBucketIndex(null);}}>{label}</button>)}
        </div> : null}
        {availableYears.length > 1 ? <select aria-label="Anno del grafico" value={data.year} disabled={loading} onChange={event => void changeYear(Number(event.currentTarget.value))}>
          {availableYears.map(year => <option value={year} key={year}>{year}</option>)}
        </select> : null}
      </div>
    </div>

    {filterOpen ? <IncomeChannelFilterModal channels={data.channels} selected={filteredChannelIds} onClose={() => setFilterOpen(false)} onApply={ids => {
      setFilteredChannelIds(ids);
      setSelectedBucketIndex(null);
      setPinnedBucketIndex(null);
    }}/> : null}

    <div className="income-channel-trend-kpis">
      <div><span>Totale periodo</span><strong>{money.format(periodTotal)}</strong></div>
      <div><span>Numero incassi</span><strong>{periodCount}</strong></div>
      <div><span>Canale principale</span><strong>{leading ? `${leading.icon ?? '•'} ${leading.name}` : '—'}</strong></div>
      <div><span>{monthlyBuckets ? 'Mese migliore' : 'Settimana migliore'}</span><strong>{peak && peak.total > 0 ? `${peak.label} · ${money.format(peak.total)}` : '—'}</strong></div>
    </div>

    {error ? <p className="inline-warning">{error}</p> : null}
    {view === 'channels' ? <>
      <div className="income-channel-comparison-toolbar">
        <div className="info-label-row">
        <div className="trend-mode-toggle report-sliding-toggle chart-mode-toggle income-channel-comparison-mode" role="group" aria-label="Unità di confronto dei canali">
          <button type="button" className={`trend-mode-button ${comparisonMode === 'index' ? 'is-active' : ''}`} aria-pressed={comparisonMode === 'index'} onClick={() => setComparisonMode('index')}>Indice 100</button>
          <button type="button" className={`trend-mode-button ${comparisonMode === 'amount' ? 'is-active' : ''}`} aria-pressed={comparisonMode === 'amount'} onClick={() => setComparisonMode('amount')}>Importi €</button>
        </div>
        <InfoHint compactOnly title="Confronto dei canali di vendita">{comparisonMode === 'index' ? 'Confronta la crescita dal primo intervallo con incassi di ciascun canale.' : 'Confronta i volumi economici effettivi dei canali.'}</InfoHint></div>
        <p className="muted info-hint-desktop-text">{comparisonMode === 'index' ? 'Confronta la crescita dal primo intervallo con incassi di ciascun canale.' : 'Confronta i volumi economici effettivi dei canali.'}</p>
      </div>
      <div className={loading ? 'income-channel-comparison-wrap is-loading' : 'income-channel-comparison-wrap'}>
        {comparisonSeries.length ? <ChannelComparisonPlot buckets={buckets} series={comparisonSeries} channelColors={channelColors} mode={comparisonMode}
          selectedIndex={displayedBucketIndex} onHover={hoverBucket} onTogglePin={togglePinnedBucket}/> : <p className="muted income-channel-comparison-empty">Seleziona almeno un canale disponibile nel periodo.</p>}
      </div>
    </> : <div ref={scrollRef} className={`income-channel-trend-scroll ${loading ? 'is-loading' : ''}`}>
      <div className={`income-channel-trend-plot ${monthlyBuckets ? '' : 'is-quarter'} ${reportPeriod?.type === 'quarter' ? 'is-report-quarter' : ''}`} role="img" aria-label={`Andamento incassi ${data.year}, ${period === 'year' ? 'anno' : period}`}>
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
          <span>{bucket.label}</span><small>{bucket.count} mov.</small>
        </div>)}
      </div>
    </div>}
      <div className="income-channel-trend-legend income-channel-basic-legend" role="list" aria-label="Legenda canali di vendita">
        {comparisonSeries.map(channel => <div key={channel.id} role="listitem">
          <span style={{background: channelColors.get(channel.id)}} aria-hidden="true"/>
          <strong>{channel.icon ?? '•'} {channel.name}</strong>
          <div className="income-channel-item-values">
            <span className="income-trend-money">{money.format(channel.total)}</span>
          </div>
          <span className="income-trend-percent">{channel.share.toFixed(1)}%</span>
        </div>)}
      </div>
  </section>;
}
