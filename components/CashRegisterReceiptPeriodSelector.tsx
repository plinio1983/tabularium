'use client';

import {useRouter, useSearchParams} from 'next/navigation';
import PeriodSelectorBox from '@/components/PeriodSelectorBox';
import ReportPeriodTypeSwitch from '@/components/ReportPeriodTypeSwitch';
import FilterIcon from '@/components/FilterIcon';
import {useCompanyTimeZone} from '@/components/CompanyTimeZoneProvider';
import {civilDateInTimeZone} from '@/lib/company-time';
import {receiptPeriodParams} from '@/lib/receipt-period';

export default function CashRegisterReceiptPeriodSelector({dateQuick, dateYear, years}: {dateQuick: string; dateYear: string; years: string[]}) {
  const router = useRouter();
  const params = useSearchParams();
  const companyNow = civilDateInTimeZone(useCompanyTimeZone());
  const fiscalHref = (fiscal: boolean) => {
    const query = new URLSearchParams(params.toString());
    if (fiscal) query.set('fiscal', 'yes');
    else query.delete('fiscal');
    return `/incomes/cash-register/receipts?${query}`;
  };
  const openFilters = () => document.querySelector<HTMLButtonElement>('[data-period-filter-source="receipt"]')?.click();
  return <>
    <div className="filter-drawer-wrapper period-filter-drawer-wrapper">
      <button className="btn btn-md btn-default app-filter-trigger" type="button" onClick={openFilters} aria-label="Filtri">
        <span className="btn-icon"><FilterIcon/></span><span className="app-filter-trigger-text">Filtri</span>
      </button>
    </div>
    <PeriodSelectorBox dateQuick={dateQuick} dateYear={dateYear} years={years} companyNow={companyNow}
    label="Selettori periodo scontrini"
    headingControl={<div className="expense-period-mode"><ReportPeriodTypeSwitch ariaLabel="Fiscalità scontrini" value={params.get('fiscal') === 'yes' ? 'fiscal' : 'all'} options={[
      {value: 'all', label: 'Tutti', href: fiscalHref(false)},
      {value: 'fiscal', label: 'Solo fiscali', href: fiscalHref(true)},
    ]}/></div>}
    onSelect={(value, year) => router.replace(`/incomes/cash-register/receipts?${receiptPeriodParams(params.toString(), value, year)}`, {scroll: false})}
    onOpenFilters={openFilters}/>
  </>;
}
