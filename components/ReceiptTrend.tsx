'use client';

import {useRef, useState, useLayoutEffect, type PointerEvent} from 'react';
import type {DailyReceiptTrend} from '@/lib/cash-register-trend';
import {useLocale, useTranslations} from 'next-intl';
import {compactEuroFor, euro} from '@/lib/money';

type Props = {
  points: DailyReceiptTrend[];
  monthly: boolean;
  index: number;
  onSelect: (index: number) => void;
};


function Plot({points, monthly, index, onSelect}: Props) {
  const locale = useLocale();
  const t = useTranslations('analytics');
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
  const ticks = [0, max / 2, max].map(value => ({value, label: compactEuroFor(locale).format(value)}));
  const left = Math.max(...ticks.map(tick => tick.label.length)) * 7 + 10;
  const bottom = height - 30;
  const span = Math.max(1, width - left - 12);
  const step = span / (monthly ? points.length : Math.max(1, last));
  const start = monthly || !last ? left + step / 2 : left;
  const x = (i: number) => start + i * step;
  const y = (value: number) => bottom - value / max * (bottom - 14);
  const line = points.map((p, i) => `${x(i)},${y(p.total)}`).join(' ');
  const spacing = 32;
  const interval = Math.ceil(spacing / step);
  const date = new Intl.DateTimeFormat(locale, monthly ? {month: 'short'} : {day: '2-digit'});

  // Project touch coordinates onto the SVG axes, including the landscape rotation.
  function position(event: PointerEvent<SVGSVGElement>) {
    const matrix = event.currentTarget.getScreenCTM();
    return matrix && new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
  }

  function select(offset: number) {
    const nearest = Math.max(0, Math.min(last, Math.round((offset - start) / step)));
    if (nearest !== index) onSelect(nearest);
  }

  return <svg ref={ref} className="receipt-mobile-plot" role="slider" tabIndex={0}
    aria-valuemin={1} aria-valuemax={points.length} aria-valuenow={index + 1}
    aria-valuetext={`${date.format(new Date(points[index].day + 'T12:00:00'))} · ${euro(points[index].total, locale)}`}
    onKeyDown={event => {
      const next = {ArrowLeft: index - 1, ArrowDown: index - 1, ArrowRight: index + 1, ArrowUp: index + 1, Home: 0, End: last};
      if (!Object.hasOwn(next, event.key)) return;
      event.preventDefault();
      onSelect(Math.max(0, Math.min(last, next[event.key as keyof typeof next])));
    }}
    aria-label={monthly ? t('monthlyCollections') : t('dailyCollections')}
    onPointerDown={event => {
      if (!event.isPrimary || event.button !== 0) {
        gesture.current = null;
        return;
      }
      const point = position(event);
      if (!point) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      gesture.current = {x: point.x, y: point.y, dragging: false};
    }}
    onPointerMove={event => {
      const start = gesture.current;
      if (!event.isPrimary || !start) return;
      const point = position(event);
      if (!point) return;
      if (!start.dragging) {
        const dx = Math.abs(point.x - start.x);
        const dy = Math.abs(point.y - start.y);
        if (Math.max(dx, dy) < 5) return;
        if (dy > dx) {
          gesture.current = null;
          return;
        }
        start.dragging = true;
      }
      select(point.x);
    }}
    onPointerUp={event => {
      const point = position(event);
      if (event.isPrimary && gesture.current && point) select(point.x);
      gesture.current = null;
    }}
    onLostPointerCapture={event => {
      if (event.isPrimary) gesture.current = null;
    }}>
    {ticks.map(({value, label}) => <g key={value}>
      <line className="cash-register-trend-grid" x1={left} x2={left + span} y1={y(value)} y2={y(value)}/>
      <text x={left - 9} y={y(value) + 4} textAnchor="end">{label}</text>
    </g>)}
    {monthly ? points.map((point, i) => {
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
      return <text key={point.day} x={Math.min(width - 12, x(i))} y={height - 7} textAnchor="middle">
        {date.format(new Date(point.day + 'T12:00:00'))}
      </text>;
    })}
  </svg>;
}

export default function ReceiptTrend(props: Props) {
  const locale = useLocale();
  const t = useTranslations('analytics');
  const {points, index, monthly, onSelect} = props;
  const point = points[index];
  const date = new Intl.DateTimeFormat(locale, monthly ? {month: 'long', year: 'numeric'} :
    {weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'}).format(new Date(point.day + 'T12:00:00'));

  return <div className="receipt-mobile">
    <Plot {...props}/>
    <div className="cash-register-trend-selection" aria-live="polite" aria-atomic="true">
      <div className="receipt-mobile-date">
        <button type="button" aria-label={monthly ? t('previousMonth') : t('previousDay')} disabled={!index} onClick={() => onSelect(index - 1)}>‹</button>
        <strong>{date}</strong>
        <button type="button" aria-label={monthly ? t('nextMonth') : t('nextDay')} disabled={index === points.length - 1} onClick={() => onSelect(index + 1)}>›</button>
      </div>
      <div><span>{t('collection')}</span><strong>{point.count ? euro(point.total, locale) : t('noTransactions')}</strong></div>
      <div><span>{t('receipts')}</span><strong>{point.count}</strong></div>
      <div><span>{t('averageReceipt')}</span><strong>{point.count ? euro(point.average, locale) : '—'}</strong></div>
    </div>
  </div>;
}
