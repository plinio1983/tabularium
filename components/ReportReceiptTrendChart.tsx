'use client';

import {useTranslations} from 'next-intl';
import {useMemo} from 'react';
import CashRegisterReceiptTrendChart from './CashRegisterReceiptTrendChart';
import {ChannelFilterButton, useChannelFilter} from './ReportChannelFilter';
import {filterReportReceiptTrend, type ReportReceiptPoint} from '@/lib/report-analysis';

export default function ReportReceiptTrendChart({points, monthly}: {
  points: ReportReceiptPoint[]; monthly: boolean;
}) {
  const t = useTranslations('analytics');
  const filter = useChannelFilter();
  const visible = useMemo(() => filterReportReceiptTrend(points, filter.selected), [points, filter.selected]);
  return <CashRegisterReceiptTrendChart points={visible} monthly={monthly}
    headerActions={filter.channels.length ? <ChannelFilterButton filter={filter}/> : null}
    emptyMessage={filter.selected !== null ? t('noReceiptsForTheSelectedChannels') : undefined}/>;
}
