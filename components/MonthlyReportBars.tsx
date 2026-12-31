'use client';

import {reportCategoryName} from '@/i18n/report-category';
import {useTranslations, useLocale} from 'next-intl';
import ExpandableChart, {ChartTitle} from './ExpandableChart';
import {useState} from 'react';
import {useRecentChartScroll} from '@/lib/hooks/use-recent-chart-scroll';
import {ChannelFilterButton, useChannelFilter} from './ReportChannelFilter';
import IncomeChannelFilterModal from './IncomeChannelFilterModal';
import type {IncomeChannelTrendChannel} from '@/lib/income-channel-trend';

const colors = ['#2563eb', '#16a34a', '#f59e0b', '#dc2626', '#7c3aed', '#0f766e', '#db2777', '#64748b'];

function compactChannelLabel(name: string) {
  const normalized = name.trim().replace(/\s+/g, ' ');
  if (normalized.length <= 24) return normalized;
  const shortened = normalized.split(' ').map(word => word.length > 10 ? `${word.slice(0, 8)}.` : word).join(' ');
  if (shortened.length <= 24) return shortened;
  const prefix = shortened.slice(0, 23);
  const boundary = prefix.lastIndexOf(' ');
  return `${boundary >= 14 ? prefix.slice(0, boundary) : prefix}…`;
}

export default function MonthlyReportBars({data: source, kind, labels = {}, colorMap = {}}: {data: IncomeChannelTrendChannel[]; kind: 'income' | 'expense'; labels?: Record<number, string>; colorMap?: Record<number, string>}) {
  const t = useTranslations('analytics');
  const locale = useLocale();
  const money = new Intl.NumberFormat(locale, {style: 'currency', currency: 'EUR', maximumFractionDigits: 0});
  const data = kind === 'expense' ? source.map(item => ({...item, name: reportCategoryName(item, t)})) : source;
  const filter = useChannelFilter(data);
  const [categories, setCategories] = useState<Set<number> | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const expense = kind === 'expense';
  const selected = expense ? categories : filter.selected;
  const visible = data.filter(item => selected === null || selected.has(item.id)).sort((a, b) => b.total - a.total);
  const scrollRef = useRecentChartScroll(`${kind}-${visible.length}`);
  const total = visible.reduce((sum, item) => sum + item.total, 0);
  const max = Math.max(...visible.map(item => Math.abs(item.total)), 1);

  return <ExpandableChart chart={expense ? 'monthlyExpense' : 'monthlyIncome'} className={`income-channel-trend-card ${expense ? 'expense-category-trend-card' : ''}`} aria-label={expense ? t('expensesByCategoryTitle') : t('incomeBySalesChannel')}>
    <div className="income-channel-trend-heading">
      <div><ChartTitle><h2>{expense ? t('expensesByCategoryTitle') : t('incomeBySalesChannel')}</h2></ChartTitle>
        <p className="muted">{expense ? t('monthlyTotalByCategoryIncludingUnpaid') : t('monthlyIncomeByChannelIncludingOutstanding')}</p>
      </div>
      {expense ? <button type="button" className={`btn btn-default btn-lg income-channel-filter-trigger${selected !== null ? ' is-filtered' : ''}`} aria-haspopup="dialog" aria-expanded={filterOpen} onClick={() => setFilterOpen(true)}>
        {t('filterCategories')}
      </button> : <ChannelFilterButton filter={filter}/>}
    </div>
    <div className="income-channel-trend-kpis">
      <div><span>{selected === null ? t('monthlyTotal') : t('selectedTotal')}</span><strong aria-live="polite">{money.format(total)}</strong></div>
      <div><span>{expense ? t('includedCategories') : t('includedChannels')}</span><strong>{visible.length} {t('of')} {data.length}</strong></div>
    </div>
    {visible.length ? <div ref={scrollRef} className="income-channel-trend-scroll">
      <div className="income-channel-trend-plot monthly-report-category-plot" style={{gridTemplateColumns: `repeat(${visible.length}, minmax(90px, 1fr))`, minWidth: visible.length * 100}}>
        {visible.map(item => <div className="income-channel-month" key={item.id}>
          <strong className="income-channel-month-value">{money.format(item.total)}</strong>
          <div className="income-channel-bar-stage">
            <div className="income-channel-total-bar" role="img" aria-label={`${item.name}: ${money.format(item.total)}`} style={{height: `${Math.abs(item.total) / max * 100}%`, background: colorMap[item.id] ?? colors[data.findIndex(row => row.id === item.id) % colors.length]}}/>
          </div>
          <span className={expense ? undefined : 'monthly-report-channel-label'} title={item.name} aria-label={item.name}>{expense ? <>{item.icon ?? ''} {labels[item.id] ?? item.name}</> : (() => {
            const [firstWord, ...rest] = (labels[item.id] ?? compactChannelLabel(item.name)).split(' ');
            return <><span style={{whiteSpace: 'nowrap'}}>{item.icon ? `${item.icon}\u00a0` : ''}{firstWord}</span>{rest.length ? ` ${rest.join(' ')}` : ''}</>;
          })()}</span>
          <small>{item.count} {t('txns')}</small>
        </div>)}
      </div>
    </div> : <p className="muted">{data.length ? t('nothingSelectedChangeTheFiltersTo') : t('noTransactionsInTheSelectedMonth')}</p>}
    {filterOpen ? <IncomeChannelFilterModal kind={kind} channels={data} selected={selected} onApply={setCategories} onClose={() => setFilterOpen(false)}/> : null}
  </ExpandableChart>;
}
