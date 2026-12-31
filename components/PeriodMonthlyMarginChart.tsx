'use client';

import {useTranslations, useLocale} from 'next-intl';
import ExpandableChart, {ChartTitle} from './ExpandableChart';
import {useState, type CSSProperties} from 'react';
import Link from 'next/link';
import MonthlyResultToggle from './MonthlyResultToggle';
import {monthName} from '@/lib/money';

const capitalize = (value: string) => value ? value[0].toUpperCase() + value.slice(1) : value;
type MonthData = {year: number; month: number; totals: {incassoTotale: number; speseTotali: number; utileLordo: number; utileNetto: number}};

export default function PeriodMonthlyMarginChart({data, annual, mode, returnTo}: {data: MonthData[]; annual: boolean; mode: 'overall' | 'fiscal'; returnTo: string}) {
  const t = useTranslations('analytics');
  const locale = useLocale();
  const euro = (value: number, digits = 0) => new Intl.NumberFormat(locale, {style: 'currency', currency: 'EUR', minimumFractionDigits: digits, maximumFractionDigits: digits}).format(value);
    const [net, setNet] = useState(false);
    const results = data.map(({totals}) => net ? totals.utileNetto : totals.utileLordo);
    const barMaximum = Math.max(1, ...data.flatMap(({totals}) => [totals.incassoTotale, totals.speseTotali]));
    const plotRange = 1 - Math.min(0, ...results) / barMaximum;
    // Negative points extend below the fixed plot. The grid reserves the largest loss in each row.
    const y = (value: number) => `${(1 - value / barMaximum) * 100}%`;
    const barStyle = (amount: number) => ({
        height: `calc(var(--bar-height) * ${amount ? Math.max(0.03, amount / barMaximum) : 0})`,
        minHeight: amount > 0 ? undefined : 0,
    });
    return <ExpandableChart chart="margin" className={annual ? 'card quarter-report-trend year-report-trend' : 'card quarter-report-trend'} aria-labelledby="quarter-report-trend-title">
            <div className="quarter-report-trend-heading">
                <p className="muted">{t('periodTrend')}</p>
                <ChartTitle><h3 id="quarter-report-trend-title">{t('incomeExpensesAnd')} {net ? t('monthlyProfitAfterVat') : t('monthlyGrossMargin')}</h3></ChartTitle>
                <MonthlyResultToggle net={net} onChange={setNet}/>
            </div>
            <div className="quarter-report-legend" aria-hidden="true"><span className="is-income">{t('incomePlural')}</span><span className="is-expense">{t('expenses')}</span></div>
            <div className="quarter-report-scroll">
                <div className="quarter-report-chart" style={{'--plot-range': plotRange} as CSSProperties}>
                    {data.map((item, index) => {
                        const result = results[index];
                        return <Link className="quarter-report-month" key={item.month} href={`/months/${item.year}/${item.month}?mode=${mode}&returnTo=${encodeURIComponent(returnTo)}`}>
                            <div className="quarter-report-bars" style={{marginBottom: `calc(var(--bar-height) * var(--trend-space) * ${Math.max(0, -result) / barMaximum})`}} aria-label={t('incomeExpenses', {v0: euro(item.totals.incassoTotale, 0), v1: euro(item.totals.speseTotali, 0)})}>
                                <i className="is-income" style={barStyle(item.totals.incassoTotale)}/>
                                <i className="is-expense" style={barStyle(item.totals.speseTotali)}/>
                                <svg className="quarter-report-line hidden-sm-up" aria-hidden="true">
                                    {index + 1 < results.length && <line className="dashboard-chart-profit-line"
                                        x1="50%" x2="150%" y1={y(result)} y2={y(results[index + 1])}/>}
                                    <circle className={result < 0 ? 'dashboard-chart-profit-point is-negative' : 'dashboard-chart-profit-point'}
                                        cx="50%" cy={y(result)} r="4"/>
                                </svg>
                            </div>
                            <div className="quarter-report-label flex justify-evenly">
                                <span className="month-full">{capitalize(monthName(item.month, locale))}</span>
                                <span className="month-short">{capitalize(monthName(item.month, locale).slice(0, 3))}</span>
                                <strong className={result < 0 ? 'is-negative' : 'is-positive'}>{euro(result, 0)}</strong>
                            </div>
                        </Link>;
                    })}
                </div>
            </div>
            {!data.length ? <p className="muted">{t('noDataForTheSelectedPeriod')}</p> : null}
        </ExpandableChart>;

}
