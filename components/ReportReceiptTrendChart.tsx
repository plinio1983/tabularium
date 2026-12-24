'use client';

import {useMemo} from 'react';
import CashRegisterReceiptTrendChart from './CashRegisterReceiptTrendChart';
import {ChannelFilterButton, useChannelFilter} from './ReportChannelFilter';
import {filterReportReceiptTrend, type ReportReceiptPoint} from '@/lib/report-analysis';

export default function ReportReceiptTrendChart({points, annual, quarterly}: {
  points: ReportReceiptPoint[]; annual: boolean; quarterly: boolean;
}) {
  const filter = useChannelFilter();
  const visible = useMemo(() => filterReportReceiptTrend(points, filter.selected), [points, filter.selected]);
  return <CashRegisterReceiptTrendChart points={visible} annual={annual} quarterly={quarterly}
    headerActions={filter.channels.length ? <ChannelFilterButton filter={filter}/> : null}
    emptyMessage={filter.selected !== null ? "Nessuno scontrino per i canali selezionati." : undefined}/>;
}
