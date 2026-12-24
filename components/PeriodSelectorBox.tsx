"use client";

import {useEffect, useState, type ReactNode} from 'react';
import YearDropdown from '@/components/YearDropdown';
import OptionPicker from '@/components/OptionPicker';
import FilterIcon from '@/components/FilterIcon';
import {defaultQuickPeriod, periodOptions, quickPeriodButtons, quickPeriodTarget, quickPeriodLabel, isRollingPeriod} from '@/lib/period-selector';

type Props = {
  dateQuick: string;
  dateYear: string;
  useFiscalPeriodFilter?: boolean;
  inactivePeriodLabel?: string;
  companyNow: Date;
  label: string;
  years?: string[];
  headingControl?: ReactNode;
  footerControl?: ReactNode;
  externalDesktopFilter?: boolean;
  quickButtons?: readonly string[];
  onSelect: (value: string, year: string) => void;
  onOpenFilters: () => void;
};

function QuickYearPicker({years, value, allowReselect, onChange}: {
  years: string[]; value: string; allowReselect: boolean; onChange: (year: string) => void;
}) {
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const media = window.matchMedia('(min-width: 761px)');
    const sync = () => setDesktop(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  if (!desktop) return <OptionPicker title="Seleziona anno" label="Anno" columns={3} value={value}
    allowReselect={allowReselect} options={years.map(value => ({value}))} onChange={onChange}/>;

  return <YearDropdown years={years} value={value} allowReselect={allowReselect} onChange={onChange}/>;
}

export default function PeriodSelectorBox({dateQuick, dateYear, useFiscalPeriodFilter = false, inactivePeriodLabel, companyNow, label, years: availableYears, headingControl, footerControl, externalDesktopFilter = false, quickButtons = quickPeriodButtons, onSelect, onOpenFilters}: Props) {
  const [pendingQuickButton, setPendingQuickButton] = useState<string | null>(null);
  useEffect(() => setPendingQuickButton(null), [dateQuick, dateYear, inactivePeriodLabel]);
  const filterOnly = useFiscalPeriodFilter && !headingControl;
  const currentQuickValue = filterOnly || inactivePeriodLabel ? '' : dateQuick || defaultQuickPeriod;
  const currentQuickYear = dateYear || String(companyNow.getFullYear());
  const years = Array.from(new Set([...(availableYears ?? Array.from({length: 8}, (_, index) => String(companyNow.getFullYear() - index))), currentQuickYear])).sort((a, b) => Number(b) - Number(a));
  const periodIgnoresYear = filterOnly || Boolean(inactivePeriodLabel) || currentQuickValue === 'custom' || currentQuickValue === 'all' || isRollingPeriod(currentQuickValue);
  const yearControl = availableYears
    ? <QuickYearPicker years={years} value={currentQuickYear} allowReselect={periodIgnoresYear}
        onChange={year => onSelect(periodIgnoresYear ? 'year_to_date' : currentQuickValue, year)}/>
    : <select aria-label="Anno" value={currentQuickYear} disabled={periodIgnoresYear}
        onChange={event => onSelect(currentQuickValue, event.currentTarget.value)}>
        {years.map(year => <option key={year} value={year}>{year}</option>)}
      </select>;
  return <div className={`trend-selectors trend-selectors-switch${externalDesktopFilter ? ' trend-selectors-external-filter' : ''}`} aria-label={label}>

    <span className="w100">Periodo</span>

    <div className="">
      <div className="trend-selectors-heading">
        {headingControl || <select aria-label="Periodo" value={currentQuickValue} onChange={(event) => {
          if (event.currentTarget.value === "custom") {
            onOpenFilters();
            return;
          }
          onSelect(event.currentTarget.value, currentQuickYear);
        }}>
          {useFiscalPeriodFilter ? <option value="" disabled>Periodo fiscale dai filtri</option> : null}
          {inactivePeriodLabel && !useFiscalPeriodFilter ? <option value="" disabled>{inactivePeriodLabel}</option> : null}
          {periodOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>}
        {yearControl}
      </div>
    </div>
    <section className="trend-period-actions">
    <div className="trend-quick-date btn-group" role="group" aria-label="Scorciatoie periodo">
      {quickButtons.map((value) => {
          const target = quickPeriodTarget(value, companyNow);
          const label = value === 'this_month' ? 'Mese' : value === 'last_3_months' ? '3 Mesi' : quickPeriodLabel(value, companyNow);
        const isActive = currentQuickValue === target.value && (isRollingPeriod(target.value) || currentQuickYear === target.year);
        const accessibleLabel = value === 'this_month' ? 'Mese in corso' : value === 'last_3_months' ? 'Mese in corso e due mesi precedenti' : value === "current_quarter" ? `Trimestre in corso, ${label}` : value === "previous_quarter" ? `Ultimo trimestre concluso, ${label}` : label;
        return <button
          key={value}
          type="button"
          className={isActive ? "btn-lg btn-action btn-active trend-quick-btn" : "btn-lg btn-action trend-quick-btn"}
          aria-pressed={isActive}
          aria-label={pendingQuickButton === value ? `Caricamento ${accessibleLabel}` : accessibleLabel}
          title={accessibleLabel}
          disabled={pendingQuickButton !== null}
          onClick={() => {
            if (isActive) return;
            setPendingQuickButton(value);
            onSelect(target.value, target.year);
          }}
        >
          {pendingQuickButton === value
            ? <span className="trend-quick-loader" aria-hidden="true" />
            : label}
        </button>;
      })}
    </div>
      {footerControl ? <div className="trend-period-extra">{footerControl}</div> : null}
      <div className="trend-period-filter">
      <button className="btn btn-lg btn-default app-filter-trigger trend-filter-trigger"
              type="button" onClick={onOpenFilters} aria-label="Filtri">
        <span className="btn-icon"><FilterIcon /></span><span className="app-filter-trigger-text">Filtri</span>
      </button>
      </div>
    </section>
  </div>;
}
