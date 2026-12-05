'use client';

import {useState} from 'react';
import Link from 'next/link';
import {monthName} from '@/lib/money';

const euro = (value: number, digits = 0) => new Intl.NumberFormat('it-IT', {style: 'currency', currency: 'EUR', minimumFractionDigits: digits, maximumFractionDigits: digits}).format(value);
const capitalize = (value: string) => value ? value[0].toUpperCase() + value.slice(1) : value;
type MonthData = {year: number; month: number; totals: {incassoTotale: number; speseTotali: number; utileLordo: number; utileNetto: number}};

export default function PeriodMonthlyMarginChart({data, annual, mode, returnTo}: {data: MonthData[]; annual: boolean; mode: 'overall' | 'fiscal'; returnTo: string}) {
    const [net, setNet] = useState(false);
    const maximum = Math.max(1, ...data.flatMap(item => [item.totals.incassoTotale, item.totals.speseTotali]));
        return <section className={annual ? 'card quarter-report-trend year-report-trend' : 'card quarter-report-trend'} aria-labelledby="quarter-report-trend-title">
            <div className="quarter-report-trend-heading">
                <p className="muted">Andamento del periodo</p>
                <h3 id="quarter-report-trend-title">Entrate, uscite e {net ? 'utile al netto IVA' : 'margine lordo'} mensile</h3>
                <div className="trend-mode-toggle report-sliding-toggle quarter-report-result-toggle" role="group" aria-label="Risultato mensile">
                    <button type="button" className={`trend-mode-button${!net ? ' is-active' : ''}`} aria-pressed={!net} onClick={() => setNet(false)}>Lordo</button>
                    <button type="button" className={`trend-mode-button${net ? ' is-active' : ''}`} aria-pressed={net} onClick={() => setNet(true)}>Netto</button>
                </div>
            </div>
            <div className="quarter-report-legend" aria-hidden="true"><span className="is-income">Entrate</span><span className="is-expense">Uscite</span></div>
            <div className="quarter-report-chart">
                {data.map(item => {
                    const result = net ? item.totals.utileNetto : item.totals.utileLordo;
                    return <Link className="quarter-report-month" key={item.month} href={`/months/${item.year}/${item.month}?mode=${mode}&returnTo=${encodeURIComponent(returnTo)}`}>
                        <div className="quarter-report-bars" aria-label={`Entrate ${euro(item.totals.incassoTotale, 0)}, uscite ${euro(item.totals.speseTotali, 0)}`}>
                            <i className="is-income" style={{height: `${item.totals.incassoTotale ? Math.max(3, item.totals.incassoTotale / maximum * 100) : 0}%`, minHeight: item.totals.incassoTotale ? undefined : 0}}/>
                            <i className="is-expense" style={{height: `${item.totals.speseTotali ? Math.max(3, item.totals.speseTotali / maximum * 100) : 0}%`, minHeight: item.totals.speseTotali ? undefined : 0}}/>
                        </div>
                        <div className="quarter-report-label flex justify-evenly">
                            <span>{capitalize(monthName(item.month))}</span>
                            <strong className={result < 0 ? 'is-negative' : 'is-positive'}>{euro(result, 0)}</strong>
                        </div>
                    </Link>;
                })}
            </div>
            {!data.length ? <p className="muted">Nessun dato nel periodo selezionato.</p> : null}
        </section>;

}
