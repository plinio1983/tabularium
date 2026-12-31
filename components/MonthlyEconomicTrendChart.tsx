'use client';

import {useTranslations, useLocale} from 'next-intl';
import {useState} from 'react';
import Link from 'next/link';
import {compactEuroFor, monthName as localizedMonth} from '@/lib/money';
import MonthlyResultToggle from './MonthlyResultToggle';
import {useRecentChartScroll} from '@/lib/hooks/use-recent-chart-scroll';

type MonthData = {
  year: number;
  month: number;
  totals: {
    incassoTotale: number;
    speseTotali: number;
    utileLordo: number;
    utileNetto: number;
  };
};

function reportHref(year: number, month: number, mode: 'overall' | 'fiscal', returnTo: string) {
  return `/months/${year}/${month}?mode=${mode}&returnTo=${encodeURIComponent(returnTo)}`;
}

export default function MonthlyEconomicTrendChart({data, year, mode, returnTo}: {
  data: MonthData[];
  year: number;
  mode: 'overall' | 'fiscal';
  returnTo: string;
}) {
  const t = useTranslations('analytics');
  const locale = useLocale();
  const euro = new Intl.NumberFormat(locale, {style: 'currency', currency: 'EUR', maximumFractionDigits: 0});
  function monthName(month: number) {
    if (!month) return '';
    const name = localizedMonth(month, locale);
    return name.charAt(0).toUpperCase() + name.slice(1);
  }
  const scrollRef = useRecentChartScroll(`${year}-${data[0]?.month}-${data.at(-1)?.month}`);
  const [net, setNet] = useState(false);
  const profitKey = net ? 'utileNetto' : 'utileLordo';
  const profitLabel = !net ? t('grossProfit') : mode === 'fiscal' ? t('taxableProfit') : t('resultAfterVat');
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const selected = selectedIndex === null ? null : data[selectedIndex];
  const values = data.flatMap(month => [month.totals.incassoTotale, month.totals.speseTotali, month.totals.utileLordo, month.totals.utileNetto]);
  const maxValue = Math.max(...values, 1);
  const minValue = Math.min(0, ...values);
  const range = Math.max(maxValue - minValue, 1);
  const axisTicks = [minValue, 0, maxValue / 2, maxValue]
    .filter((value, index, all) => all.indexOf(value) === index)
    .map(value => ({value, label: euro.format(value)}));
  function renderChart(chartData: MonthData[], startIndex: number, width: number) {
    const height = 300;
    const mobile = width <= 420;
    const ticks = axisTicks.map(tick => ({...tick, label: mobile ? compactEuroFor(locale).format(tick.value) : tick.label}));
    const left = Math.max(mobile ? 38 : 42, ...ticks.map(tick => tick.label.length * (mobile ? 7.5 : 7) + (mobile ? 10 : 16)));
    const right = mobile ? 6 : 18;
    const top = 24;
    const bottom = 48;
    const chartWidth = width - left - right;
    const chartHeight = height - top - bottom;
    const groupWidth = chartWidth / Math.max(chartData.length, 1);
    const y = (value: number) => top + ((maxValue - value) / range) * chartHeight;
    const baselineY = y(0);
    const profitPoints = chartData.map((month, index) => {
      const x = left + groupWidth * index + groupWidth / 2;
      return `${x},${y(month.totals[profitKey])}`;
    }).join(' ');
    return (
        <svg className="dashboard-economic-chart" viewBox={`0 0 ${width} ${height}`} role="img"
             aria-label={t('monthlyIncomeExpensesAndForFrom', {v0: profitLabel.toLowerCase(), v1: year, v2: monthName(chartData[0]?.month), v3: monthName(chartData[chartData.length - 1]?.month)})}>
          {ticks.map(({value, label}) => {
            const gridY = y(value);
            return <g key={value}>
              <line className={value === 0 ? 'dashboard-chart-zero-line' : 'dashboard-chart-grid-line'}
                    x1={left} y1={gridY} x2={width - right} y2={gridY}/>
              <text className="dashboard-chart-axis-label" x={left - (mobile ? 5 : 8)} y={gridY + 4} textAnchor="end"><title>{euro.format(value)}</title>{label}</text>
            </g>;
          })}
          {chartData.map((month, index) => {
            const center = left + groupWidth * index + groupWidth / 2;
            const barWidth = Math.min(mobile ? 32 : 22, groupWidth * (mobile ? .32 : .28));
            const incomeY = y(month.totals.incassoTotale);
            const expenseY = y(month.totals.speseTotali);
            return <g key={`${month.year}-${month.month}`}>
              <rect className="dashboard-chart-income-bar" x={center - barWidth - 2} y={incomeY}
                    width={barWidth} height={Math.max(baselineY - incomeY, 0)} rx="3"/>
              <rect className="dashboard-chart-expense-bar" x={center + 2} y={expenseY}
                    width={barWidth} height={Math.max(baselineY - expenseY, 0)} rx="3"/>
              <text className="dashboard-chart-month-label" x={center} y={height - 20} textAnchor="middle">{monthName(month.month).slice(0, 3)}</text>
            </g>;
          })}
          <polyline className="dashboard-chart-profit-line" points={profitPoints}/>
          {chartData.map((month, index) => {
            const x = left + groupWidth * index + groupWidth / 2;
            const pointY = y(month.totals[profitKey]);
            const tooltipWidth = 270;
            const tooltipX = Math.max(left, Math.min(x - tooltipWidth / 2, width - right - tooltipWidth));
            const tooltipY = pointY > top + 66 ? pointY - 64 : pointY + 13;
            const label = monthName(month.month);
            return <g key={`profit-${month.month}`}
                      className={`dashboard-chart-profit-marker ${selectedIndex === startIndex + index ? 'is-selected' : ''}`}
                      tabIndex={0} role="button"
                      aria-label={t('showMonthlyDetails', {v0: label, v1: profitLabel.toLowerCase(), v2: euro.format(month.totals[profitKey])})}
                      onMouseEnter={() => setSelectedIndex(startIndex + index)} onFocus={() => setSelectedIndex(startIndex + index)}
                      onClick={() => setSelectedIndex(startIndex + index)}>
              <circle className="dashboard-chart-profit-hit-area" cx={x} cy={pointY} r="12"/>
              <circle className={month.totals[profitKey] < 0 ? 'dashboard-chart-profit-point is-negative' : 'dashboard-chart-profit-point'} cx={x} cy={pointY} r="4"/>
              <g className="dashboard-chart-profit-tooltip" aria-hidden="true">
                <rect x={tooltipX} y={tooltipY} width={tooltipWidth} height="52" rx="8"/>
                <text x={tooltipX + 12} y={tooltipY + 19}>{label}</text>
                <text className="dashboard-chart-profit-tooltip-value" x={tooltipX + 12} y={tooltipY + 40}>{profitLabel}: {euro.format(month.totals[profitKey])}</text>
              </g>
            </g>;
          })}
        </svg>
    );
  }

  return <section id="andamento" className="card dashboard-insight-card full dashboard-anchor-section hidden-sm-down">
    <div className="monthly-economic-heading">
      <h2>{t('incomeExpensesAndProfitByMonth')}</h2>
      {data.length > 0 && <MonthlyResultToggle net={net} onChange={setNet}/>}
    </div>
    <div className="dashboard-chart-legend mt-12" aria-label={t('legend')}>
      <span><i className="legend-income"/>{t('incomePlural')}</span>
      <span><i className="legend-expense"/>{t('expenses')}</span>
      <span><i className="legend-profit"/>{profitLabel}</span>
    </div>
    {data.length ? <>
      <div ref={scrollRef} className="dashboard-svg-chart-scroll monthly-economic-desktop-chart">
        {renderChart(data, 0, 960)}
      </div>
      <div className="monthly-economic-mobile-charts">
        {Array.from({length: Math.ceil(data.length / 3)}, (_, row) => {
          const startIndex = row * 3;
          const rowData = data.slice(startIndex, startIndex + 3);
          return <div className="monthly-economic-chart-row" key={`${rowData[0].year}-${rowData[0].month}`}>
            <h3>{rowData.map(month => monthName(month.month)).join(' · ')}</h3>
            {renderChart(rowData, startIndex, 420)}
          </div>;
        })}
      </div>
      <div className={`monthly-economic-selection-scroll ${selected ? '' : 'is-empty'}`}>
        {selected ? <div className="monthly-economic-selection">
          <div><span>{t('incomePlural')}</span><strong>{euro.format(selected.totals.incassoTotale)}</strong></div>
          <div><span>{t('expenses')}</span><strong>{euro.format(selected.totals.speseTotali)}</strong></div>
          <div><span>{profitLabel}</span><strong>{euro.format(selected.totals[profitKey])}</strong></div>
          <Link className="btn btn-lg btn-default" href={reportHref(selected.year, selected.month, mode, returnTo)}>{t('report')} {monthName(selected.month)}</Link>
        </div> : <p className="muted">{t('selectAPointToSeeMonthly')}</p>}
      </div>
    </> : <p className="muted">{t('noCompletedMonthsInTheSelected')}</p>}
  </section>;
}
