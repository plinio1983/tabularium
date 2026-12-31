"use client";

import {useTranslations} from 'next-intl';
import {useSearchParams} from 'next/navigation';
import ReportPeriodTypeSwitch from '@/components/ReportPeriodTypeSwitch';
import PeriodSelectorBox from '@/components/PeriodSelectorBox';
import IncomeTypeSwitch from '@/components/IncomeTypeSwitch';
import FilterIcon from '@/components/FilterIcon';
import {useCompanyTimeZone} from '@/components/CompanyTimeZoneProvider';
import {civilDateInTimeZone} from '@/lib/company-time';
import {quickPeriodButtons} from '@/lib/period-selector';
import {incomePeriodHref, expensePeriodForMode} from '@/lib/expense-period-selector';

type Props = {years: string[]; dateQuick: string; dateYear: string; useFiscalPeriodFilter: boolean; billingPeriodQuick: string; billingPeriodYear: string};

function openFiltersDrawer() {
  document.querySelector<HTMLButtonElement>('[data-period-filter-source="income"]')?.click();
}

export default function IncomeTrendSelectors({years, dateQuick, dateYear, useFiscalPeriodFilter: accounting, billingPeriodQuick, billingPeriodYear}: Props) {
  const tr = useTranslations('records');
  const search = useSearchParams().toString();
  const companyNow = civilDateInTimeZone(useCompanyTimeZone());
  const value = accounting ? (billingPeriodQuick ? expensePeriodForMode(billingPeriodQuick, true) : 'custom') : dateQuick;
  const year = (accounting ? billingPeriodYear : dateYear) || String(companyNow.getFullYear());
  const go = (value: string, year: string, mode = accounting) => {
    window.location.href = incomePeriodHref(window.location.search, value, year, mode);
  };
  return <><PeriodSelectorBox years={years} dateQuick={value} dateYear={year}
    companyNow={companyNow} label={tr('incomePeriod')}
    externalDesktopFilter
    headingControl={<div className="expense-period-mode">
      <ReportPeriodTypeSwitch value={accounting ? 'accounting' : 'order'} options={[
        {value: 'order', label: tr('orderDate'), href: incomePeriodHref(search, expensePeriodForMode(value, false), year, false)},
        {value: 'accounting', label: tr('accountingPeriod'), mobileLabel: tr('acctPeriod'), href: incomePeriodHref(search, expensePeriodForMode(value, true), year, true)},
      ]}/>
    </div>}
    quickButtons={accounting ? ['this_month', 'last_3_months', 'current_quarter', 'previous_quarter', 'year_to_date'] : quickPeriodButtons}
    onSelect={(value, year) => go(value, year)} onOpenFilters={openFiltersDrawer}/>
    <div className="income-type-switch-row"><IncomeTypeSwitch filter="fiscal"/><IncomeTypeSwitch/>
      <button className="btn btn-lg btn-default app-filter-trigger income-summary-filter-trigger"
        type="button" onClick={openFiltersDrawer} aria-label={tr('filters')}>
        <span className="btn-icon"><FilterIcon/></span><span className="app-filter-trigger-text">{tr('filters')}</span>
      </button>
    </div></>;
}
