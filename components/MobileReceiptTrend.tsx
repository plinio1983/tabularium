'use client';

import {useRef, useState, useLayoutEffect, type PointerEvent} from 'react';
import type {DailyReceiptTrend} from '@/lib/cash-register-trend';
import {euro} from '@/lib/money';

type Props = {
  points: DailyReceiptTrend[];
  annual: boolean;
  quarterly: boolean;
  index: number;
  onSelect: (index: number) => void;
};

const axisAmount = new Intl.NumberFormat('it-IT', {notation: 'compact', maximumFractionDigits: 1});

function Plot({points, annual, quarterly, index, onSelect}: Props) {
  const ref = useRef<SVGSVGElement>(null);
  const gesture = useRef<{x: number; y: number; dragging: boolean} | null>(null);
  const [{width, height}, resize] = useState({width: 320, height: 190});
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const {width, height} = entry.contentRect;
      if (width && height) resize({width, height});
    });
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);

  const last = points.length - 1;
  const max = Math.max(1, ...points.map(p => p.total));
  const ticks = [0, max / 2, max].map(value => ({value, label: axisAmount.format(value) + ' €'}));
  const left = Math.max(...ticks.map(tick => tick.label.length)) * 7 + 10;
  const bottom = height - 30;
  const span = Math.max(1, width - left - 12);
  const step = span / (annual ? points.length : Math.max(1, last));
  const start = annual || !last ? left + step / 2 : left;
  const x = (i: number) => start + i * step;
  const y = (value: number) => bottom - value / max * (bottom - 14);
  const line = points.map((p, i) => `${x(i)},${y(p.total)}`).join(' ');
  const spacing = quarterly ? 48 : 32;
  const interval = quarterly ? 7 * Math.ceil(spacing / (7 * step)) : Math.ceil(spacing / step);
  const date = new Intl.DateTimeFormat('it-IT', annual ? {month: 'short'} :
    quarterly ? {day: '2-digit', month: '2-digit'} : {day: '2-digit'});

  function select(event: PointerEvent<SVGSVGElement>) {
    const offset = event.clientX - event.currentTarget.getBoundingClientRect().left;
    const nearest = Math.max(0, Math.min(last, Math.round((offset - start) / step)));
    if (nearest !== index) onSelect(nearest);
  }

  return <svg ref={ref} className="receipt-mobile-plot" role="img"
    aria-label={annual ? 'Incasso mensile' : 'Incasso giornaliero'}
    onPointerDown={event => {
      if (!event.isPrimary || event.button !== 0) {
        gesture.current = null;
        return;
      }
      event.currentTarget.setPointerCapture(event.pointerId);
      gesture.current = {x: event.clientX, y: event.clientY, dragging: false};
    }}
    onPointerMove={event => {
      const start = gesture.current;
      if (!event.isPrimary || !start) return;
      if (!start.dragging) {
        const dx = Math.abs(event.clientX - start.x);
        const dy = Math.abs(event.clientY - start.y);
        if (Math.max(dx, dy) < 5) return;
        if (dy > dx) {
          gesture.current = null;
          return;
        }
        start.dragging = true;
      }
      select(event);
    }}
    onPointerUp={event => {
      if (event.isPrimary && gesture.current) select(event);
      gesture.current = null;
    }}
    onLostPointerCapture={event => {
      if (event.isPrimary) gesture.current = null;
    }}>
    {ticks.map(({value, label}) => <g key={value}>
      <line className="cash-register-trend-grid" x1={left} x2={left + span} y1={y(value)} y2={y(value)}/>
      <text x={left - 9} y={y(value) + 4} textAnchor="end">{label}</text>
    </g>)}
    {annual ? points.map((point, i) => {
      const bar = Math.min(42, step * .7);
      return <rect key={point.day} x={x(i) - bar / 2} width={bar} rx={3}
        y={y(point.total)} height={bottom - y(point.total)} fill={i === index ? '#2563eb' : '#93bafd'}/>;
    }) : last > 0 && <>
      <polygon className="cash-register-trend-area" points={`${left},${bottom} ${line} ${x(last)},${bottom}`}/>
      <polyline className="cash-register-trend-line" points={line}/>
    </>}
    <line x1={x(index)} x2={x(index)} y1={10} y2={bottom} stroke="#2563eb" strokeDasharray="3 3"/>
    <circle cx={x(index)} cy={y(points[index].total)} r={5} fill="#2563eb" stroke="white" strokeWidth={2}/>
    {points.map((point, i) => {
      if (i !== last && (i % interval || x(last) - x(i) < spacing)) return null;
      return <text key={point.day} x={Math.min(width - (quarterly ? 18 : 12), x(i))} y={height - 7} textAnchor="middle">
        {date.format(new Date(point.day + 'T12:00:00'))}
      </text>;
    })}
  </svg>;
}

export default function MobileReceiptTrend(props: Props) {
  const {points, index, annual, onSelect} = props;
  const dialog = useRef<HTMLDialogElement>(null);
  const [expanded, setExpanded] = useState(false);
  const point = points[index];
  const unit = annual ? 'Mese' : 'Giorno';
  const date = new Intl.DateTimeFormat('it-IT', annual ? {month: 'long', year: 'numeric'} :
    {weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'}).format(new Date(point.day + 'T12:00:00'));

  const chart = <>
    <Plot {...props}/>
    <div className="cash-register-trend-selection" aria-live="polite" aria-atomic="true">
      <div className="receipt-mobile-date">
        <button type="button" aria-label={unit + ' precedente'} disabled={!index} onClick={() => onSelect(index - 1)}>‹</button>
        <strong>{date}</strong>
        <button type="button" aria-label={unit + ' successivo'} disabled={index === points.length - 1} onClick={() => onSelect(index + 1)}>›</button>
      </div>
      <div><span>Incasso</span><strong>{point.count ? euro(point.total) : 'Nessun movimento'}</strong></div>
      <div><span>Scontrini</span><strong>{point.count}</strong></div>
      <div><span>Ticket medio</span><strong>{point.count ? euro(point.average) : '—'}</strong></div>
    </div>
  </>;

  return <>
    <div className="receipt-mobile">
      <button className="receipt-expand" type="button" onClick={() => {
        setExpanded(true);
        dialog.current?.showModal();
      }}>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <path d="M1 6V1h5m4 0h5v5m0 4v5h-5m-4 0H1v-5"/>
        </svg>
        Ingrandisci
      </button>
      {chart}
    </div>
    <dialog ref={dialog} className="receipt-mobile receipt-expanded" aria-label="Andamento scontrini" onClose={() => setExpanded(false)}>
      <header><strong>Andamento scontrini</strong><button type="button" onClick={() => dialog.current?.close()}>Chiudi</button></header>
      {expanded && chart}
    </dialog>
  </>;
}
