"use client";

import ExpandableChart, {ChartTitle} from './ExpandableChart';
import ReceiptTrend from './ReceiptTrend';
import InfoHint from '@/components/InfoHint';
import {useMemo, useState, type ReactNode} from 'react';
import type {DailyReceiptTrend} from '@/lib/cash-register-trend';
import {euro} from '@/lib/money';

function dayLabel(value: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat('it-IT', options).format(new Date(`${value}T12:00:00`)).replace('.', '');
}

export default function CashRegisterReceiptTrendChart({points, annual = false, quarterly = false, periodSelector, headerActions, activeFilters, emptyMessage}: {points: DailyReceiptTrend[]; annual?: boolean; quarterly?: boolean; periodSelector?: ReactNode; headerActions?: ReactNode; activeFilters?: ReactNode; emptyMessage?: string}) {
  const lastActiveIndex = points.reduce((last, point, index) => point.count ? index : last, 0);
  const [selection, setSelection] = useState<{points: DailyReceiptTrend[]; index: number} | null>(null);
  const selectedIndex = selection?.points === points ? selection.index : lastActiveIndex;
  const setSelectedIndex = (index: number) => setSelection({points, index});
  const totals = useMemo(() => {
    const total = points.reduce((sum, point) => sum + point.total, 0);
    const count = points.reduce((sum, point) => sum + point.count, 0);
    const best = points.reduce<DailyReceiptTrend | null>(
      (current, point) => !current || point.total > current.total ? point : current,
      null,
    );
    return {total, count, average: count ? total / count : 0, best};
  }, [points]);

  return <ExpandableChart chart="receipts" enabled={points.length > 0} className="card cash-register-trend-card fixed" aria-labelledby="cash-register-trend-title">
    <div className="cash-register-trend-heading">
      <div>
        <ChartTitle><div className="info-title-row"><h2 id="cash-register-trend-title">Andamento scontrini</h2><InfoHint compactOnly title="Lettura del grafico">Incasso {annual ? 'mensile' : 'giornaliero'} fino all’ultimo scontrino registrato. {annual ? 'I mesi' : 'I giorni'} precedenti senza movimenti restano visibili a zero.</InfoHint></div></ChartTitle><p className="muted info-hint-desktop-text">Incasso {annual ? 'mensile' : 'giornaliero'} fino all’ultimo scontrino registrato. {annual ? 'I mesi' : 'I giorni'} precedenti senza movimenti restano visibili a zero.</p>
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

    {points.length > 0 && <ReceiptTrend points={points} annual={annual} quarterly={quarterly} index={selectedIndex}
      onSelect={setSelectedIndex}/>}
    {!points.length && <div className="record-empty-state">{emptyMessage ?? 'Nessun dato disponibile per il periodo selezionato.'}</div>}
    {activeFilters}
  </ExpandableChart>;
}
