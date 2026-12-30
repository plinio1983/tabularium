"use client";

import MobileReceiptTrend from './MobileReceiptTrend';
import InfoHint from '@/components/InfoHint';
import {useMemo, useState, type ReactNode} from 'react';
import type {DailyReceiptTrend} from '@/lib/cash-register-trend';
import {euro} from '@/lib/money';
import {useRecentChartScroll} from '@/lib/hooks/use-recent-chart-scroll';

function dayLabel(value: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat('it-IT', options).format(new Date(`${value}T12:00:00`)).replace('.', '');
}

export default function CashRegisterReceiptTrendChart({points, annual = false, quarterly = false, periodSelector, headerActions, activeFilters, emptyMessage}: {points: DailyReceiptTrend[]; annual?: boolean; quarterly?: boolean; periodSelector?: ReactNode; headerActions?: ReactNode; activeFilters?: ReactNode; emptyMessage?: string}) {
  const scrollRef = useRecentChartScroll(`${annual}-${points[0]?.day ?? ''}-${points.at(-1)?.day ?? ''}-${points.length}`);
  const lastActiveIndex = points.reduce((last, point, index) => point.count ? index : last, 0);
  const [selection, setSelection] = useState<{points: DailyReceiptTrend[]; index: number} | null>(null);
  const selectedIndex = selection?.points === points ? selection.index : lastActiveIndex;
  const setSelectedIndex = (index: number) => setSelection({points, index});
  const selected = points[selectedIndex];
  const totals = useMemo(() => {
    const total = points.reduce((sum, point) => sum + point.total, 0);
    const count = points.reduce((sum, point) => sum + point.count, 0);
    const best = points.reduce<DailyReceiptTrend | null>(
      (current, point) => !current || point.total > current.total ? point : current,
      null,
    );
    return {total, count, average: count ? total / count : 0, best};
  }, [points]);

  // The desktop SVG stays mounted during mobile scrubbing.
  const pointLabels = useMemo(() => points.map(point =>
    `${dayLabel(point.day, annual ? {month: 'long', year: 'numeric'} : {day: 'numeric', month: 'long'})}: ${point.count ? `${euro(point.total)}, ${point.count} scontrini` : 'nessun movimento'}`,
  ), [points, annual]);

  const maxValue = Math.max(...points.map(point => point.total), 1);
  const left = quarterly ? Math.max(88, euro(maxValue).length * 9 + 12) : 68;
  const right = quarterly ? 32 : 20;
  const width = Math.max(720, quarterly ? left + right + (points.length - 1) * 10 : points.length * 28);
  const height = 290;
  const top = 24;
  const bottom = 46;
  const chartWidth = width - left - right;
  const chartHeight = height - top - bottom;
  const x = (index: number) => left + chartWidth * index / Math.max(points.length - 1, 1);
  const y = (value: number) => top + (1 - value / maxValue) * chartHeight;
  const baseline = top + chartHeight;
  const linePoints = points.map((point, index) => `${x(index)},${y(point.total)}`).join(' ');
  const areaPoints = `${left},${baseline} ${linePoints} ${x(points.length - 1)},${baseline}`;
  const spansMonths = new Set(points.map(point => point.day.slice(0, 7))).size > 1;
  const labelEvery = points.length > 20 ? 3 : points.length > 12 ? 2 : 1;
  function showDate(index: number) {
    const last = points.length - 1;
    if (index === 0 || index === last) return true;
    if (quarterly) return index % 7 === 0 && x(last) - x(index) >= 60;
    return index % labelEvery === 0;
  }

  return <section className="card cash-register-trend-card fixed" aria-labelledby="cash-register-trend-title">
    <div className="cash-register-trend-heading">
      <div>
        <div className="info-title-row"><h2 id="cash-register-trend-title">Andamento scontrini</h2><InfoHint compactOnly title="Lettura del grafico">Incasso {annual ? 'mensile' : 'giornaliero'} fino all’ultimo scontrino registrato. {annual ? 'I mesi' : 'I giorni'} precedenti senza movimenti restano visibili a zero.</InfoHint></div><p className="muted info-hint-desktop-text">Incasso {annual ? 'mensile' : 'giornaliero'} fino all’ultimo scontrino registrato. {annual ? 'I mesi' : 'I giorni'} precedenti senza movimenti restano visibili a zero.</p>
      </div>
      {headerActions}
    </div>
    {periodSelector}
    <div className="cash-register-trend-kpis">
        <div><span>Incasso</span><strong>{euro(totals.total)}</strong></div>
        <div><span>Scontrini</span><strong>{totals.count}</strong></div>
        <div><span>Ticket medio</span><strong>{euro(totals.average)}</strong></div>
        <div><span>{annual ? 'Mese migliore' : 'Giorno migliore'}</span><strong>{totals.best?.count ? dayLabel(totals.best.day, annual ? {month: 'short'} : {day: '2-digit', month: 'short'}) : '—'}</strong></div>
    </div>

    <MobileReceiptTrend points={points} annual={annual} quarterly={quarterly} index={selectedIndex}
      onSelect={setSelectedIndex} headerActions={headerActions} emptyMessage={emptyMessage}/>
    {points.length ? <>
      <div ref={scrollRef} className="cash-register-trend-chart-scroll">
        <svg className={`cash-register-trend-chart${quarterly ? ' is-quarter' : ''}`} viewBox={`0 0 ${width} ${height}`} role="img"
             style={quarterly ? {minWidth: width} : undefined}
             aria-label={`Grafico dell’incasso ${annual ? 'mensile' : 'giornaliero'} degli scontrini`}>
          <polygon className="cash-register-trend-area" points={areaPoints}/>
          {[0, maxValue / 2, maxValue].map((value, index) => {
            const gridY = y(value);
            return <g key={index}>
              <line className="cash-register-trend-grid" x1={left} y1={gridY} x2={width - right} y2={gridY}/>
              <text className="cash-register-trend-axis-label" x={left - 9} y={gridY + 4} textAnchor="end">
                {euro(value)}
              </text>
            </g>;
          })}
          <polyline className="cash-register-trend-line" points={linePoints}/>
          {points.map((point, index) => <g key={point.day}>
            {showDate(index)
              ? <text className="cash-register-trend-day-label" x={x(index)} y={height - 18} textAnchor="middle">
                  {dayLabel(point.day, annual ? {month: 'short'} : quarterly || spansMonths ? {day: '2-digit', month: 'short'} : {day: '2-digit'})}
                </text>
              : null}
            <circle
              className={[
                'cash-register-trend-point',
                point.count ? 'has-data' : 'is-empty',
                selectedIndex === index ? 'is-selected' : '',
              ].filter(Boolean).join(' ')}
              cx={x(index)}
              cy={y(point.total)}
              r={selectedIndex === index ? 6 : point.count ? 4 : 2.5}
              tabIndex={0}
              role="button"
              aria-label={pointLabels[index]}
              onFocus={() => setSelectedIndex(index)}
              onClick={() => setSelectedIndex(index)}
              onKeyDown={event => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  setSelectedIndex(index);
                }
              }}
            />
          </g>)}
        </svg>
      </div>
      {selected ? <div className={selected.count ? 'cash-register-trend-selection' : 'cash-register-trend-selection is-empty'} aria-live="polite">
        <div><span>{annual ? 'Mese' : 'Data'}</span><strong>{dayLabel(selected.day, annual ? {month: 'long', year: 'numeric'} : {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'})}</strong></div>
        <div><span>Incasso</span><strong>{selected.count ? euro(selected.total) : 'Nessun movimento'}</strong></div>
        <div><span>Scontrini</span><strong>{selected.count}</strong></div>
        <div><span>Ticket medio</span><strong>{selected.count ? euro(selected.average) : '—'}</strong></div>
      </div> : null}
    </> : <div className="record-empty-state">{emptyMessage ?? 'Nessun dato disponibile per il periodo selezionato.'}</div>}
    {activeFilters}
  </section>;
}
