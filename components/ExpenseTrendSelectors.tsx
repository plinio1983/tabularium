"use client";

import {useTranslations} from 'next-intl';
import {useSearchParams} from 'next/navigation';
import ReportPeriodTypeSwitch from '@/components/ReportPeriodTypeSwitch';
import PeriodSelectorBox from '@/components/PeriodSelectorBox';
import {useCompanyTimeZone} from '@/components/CompanyTimeZoneProvider';
import {civilDateInTimeZone} from '@/lib/company-time';
import {quickPeriodButtons} from '@/lib/period-selector';
import {expensePeriodHref, expensePeriodForMode} from '@/lib/expense-period-selector';

type Props = {years: string[]; dateQuick: string; dateYear: string; useFiscalPeriodFilter: boolean; billingPeriodQuick: string; billingPeriodYear: string};

function openFiltersDrawer() {
  document.querySelector<HTMLButtonElement>('[data-period-filter-source="expense"]')?.click();
}

export default function ExpenseTrendSelectors({years, dateQuick, dateYear, useFiscalPeriodFilter: accounting, billingPeriodQuick, billingPeriodYear}: Props) {
  const tr = useTranslations('records');
  const search = useSearchParams().toString();
  const companyNow = civilDateInTimeZone(useCompanyTimeZone());
  const value = accounting ? (billingPeriodQuick ? expensePeriodForMode(billingPeriodQuick, true) : 'custom') : dateQuick;
  const year = (accounting ? billingPeriodYear : dateYear) || String(companyNow.getFullYear());
  const go = (value: string, year: string, mode = accounting) => {
    window.location.href = expensePeriodHref(window.location.search, value, year, mode);
  };
  return <PeriodSelectorBox years={years} dateQuick={value} dateYear={year}
    companyNow={companyNow} label={tr('expensePeriod')}
    headingControl={<div className="expense-period-mode">
      <ReportPeriodTypeSwitch value={accounting ? 'accounting' : 'order'} options={[
        {value: 'order', label: tr('orderDate'), href: expensePeriodHref(search, expensePeriodForMode(value, false), year, false)},
        {value: 'accounting', label: tr('accountingPeriod'), mobileLabel: tr('acctPeriod'), href: expensePeriodHref(search, expensePeriodForMode(value, true), year, true)},
      ]}/>
    </div>}
    quickButtons={accounting ? ['this_month', 'last_3_months', 'current_quarter', 'previous_quarter', 'year_to_date'] : quickPeriodButtons}
    onSelect={(value, year) => go(value, year)} onOpenFilters={openFiltersDrawer}/>;
}
