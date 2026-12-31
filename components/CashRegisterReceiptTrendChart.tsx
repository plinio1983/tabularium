"use client";
import {useTranslations, useLocale} from 'next-intl';

import ExpandableChart, {ChartTitle} from './ExpandableChart';
import ReceiptTrend from './ReceiptTrend';
import InfoHint from '@/components/InfoHint';
import {useMemo, useState, type ReactNode} from 'react';
import type {DailyReceiptTrend} from '@/lib/cash-register-trend';
import {euro} from '@/lib/money';

export default function CashRegisterReceiptTrendChart({points, monthly = false, periodSelector, headerActions, activeFilters, emptyMessage}: {points: DailyReceiptTrend[]; monthly?: boolean; periodSelector?: ReactNode; headerActions?: ReactNode; activeFilters?: ReactNode; emptyMessage?: string}) {
  const t = useTranslations('analytics');
  const locale = useLocale();
  function dayLabel(value: string, options: Intl.DateTimeFormatOptions) {
    return new Intl.DateTimeFormat(locale, options).format(new Date(`${value}T12:00:00`)).replace('.', '');
  }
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
        <ChartTitle><div className="info-title-row"><h2 id="cash-register-trend-title">{t('receiptTrends')}</h2><InfoHint compactOnly title={t('howToReadThisChart')}>{monthly ? t('monthlyCollections') : t('dailyCollections')} {t('upToTheLastRecordedReceipt')} {monthly ? t('previousMonths') : t('previousDays')} {t('withNoTransactionsAreShownAs')}</InfoHint></div></ChartTitle><p className="muted info-hint-desktop-text">{monthly ? t('monthlyCollections') : t('dailyCollections')} {t('upToTheLastRecordedReceipt')} {monthly ? t('previousMonths') : t('previousDays')} {t('withNoTransactionsAreShownAs')}</p>
      </div>
      {headerActions}
    </div>
    {periodSelector}
    <div className="cash-register-trend-kpis">
        <div><span>{t('collection')}</span><strong>{euro(totals.total, locale)}</strong></div>
        <div><span>{t('receipts')}</span><strong>{totals.count}</strong></div>
        <div><span>{t('averageReceipt')}</span><strong>{euro(totals.average, locale)}</strong></div>
        <div><span>{monthly ? t('bestMonth') : t('bestDay')}</span><strong>{totals.best?.count ? dayLabel(totals.best.day, monthly ? {month: 'short'} : {day: '2-digit', month: 'short'}) : '—'}</strong></div>
    </div>

    {points.length > 0 && <ReceiptTrend points={points} monthly={monthly} index={selectedIndex}
      onSelect={setSelectedIndex}/>}
    {!points.length && <div className="record-empty-state">{emptyMessage ?? t('noReceiptData')}</div>}
    {activeFilters}
  </ExpandableChart>;
}
