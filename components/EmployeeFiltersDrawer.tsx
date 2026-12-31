'use client';

import {useTranslations} from 'next-intl';
import {useId, useState, type ReactNode} from 'react';
import FilterDrawer from "./FilterDrawer";
import EntityFormActions from "./EntityFormActions";
import {useRouter} from "next/navigation";
import FilterIcon from '@/components/FilterIcon';

type Filters = Record<string, string | string[] | undefined>;
const value = (filters: Filters, key: string) => { const item = filters[key]; return Array.isArray(item) ? item[0] ?? '' : item ?? ''; };

function FilterField({label, icon, children}: {label: string; icon: string; children: ReactNode}) {
  return <div className="app-form-field record-filter-field"><span className="app-form-field-label"><span className="app-form-field-icon" aria-hidden="true">{icon}</span>{label}</span>{children}</div>;
}

export default function EmployeeFiltersDrawer({filters}: {filters: Filters}) {
  const tr = useTranslations('records');
  const [open, setOpen] = useState(false);
  const formId = useId();
  const router = useRouter();

  const drawer = <FilterDrawer open={open} onClose={() => setOpen(false)} title={tr('employeeFilters')} panelClassName="record-filter-drawer-panel"
      actions={<EntityFormActions layout="drawer" formId={formId} onCancel={() => setOpen(false)} submitLabel={tr('filter')} onReset={() => {setOpen(false); router.push('/employees');}}/>}>
      <form id={formId} key={JSON.stringify(filters)} className="record-filters recurring-drawer-filters record-styled-drawer-filters party-filters" action="/employees" method="get">
        {value(filters, 'search') ? <input type="hidden" name="search" value={value(filters, 'search')}/> : null}
        <FilterField label={tr('firstName')} icon="♙"><input name="firstName" defaultValue={value(filters, 'firstName')} placeholder={tr('firstName')}/></FilterField>
        <FilterField label={tr('surname')} icon="♙"><input name="lastName" defaultValue={value(filters, 'lastName')} placeholder={tr('surname')}/></FilterField>
        <FilterField label={tr('employeeId2')} icon="#"><input name="employeeCode" defaultValue={value(filters, 'employeeCode')} placeholder={tr('eGEmp001')}/></FilterField>
        <FilterField label={tr('taxId')} icon="▤"><input name="taxCode" defaultValue={value(filters, 'taxCode')} placeholder={tr('taxId')}/></FilterField>
        <FilterField label={tr('email')} icon="@"><input type="email" name="email" defaultValue={value(filters, 'email')} placeholder={tr('email')}/></FilterField>
        <FilterField label={tr('phone')} icon="☎"><input name="phone" defaultValue={value(filters, 'phone')} placeholder={tr('phone')}/></FilterField>
        <FilterField label="IBAN" icon="▥"><input name="iban" defaultValue={value(filters, 'iban')} placeholder="IBAN"/></FilterField>
        <FilterField label={tr('status')} icon="●"><select name="status" defaultValue={value(filters, 'status')}><option value="">{tr('all')}</option><option value="ACTIVE">{tr('active2')}</option><option value="INACTIVE">{tr('inactive2')}</option></select></FilterField>
        <FilterField label={tr('hireDateFrom')} icon="◷"><input type="date" name="hiredFrom" defaultValue={value(filters, 'hiredFrom')}/></FilterField>
        <FilterField label={tr('hireDateTo')} icon="◷"><input type="date" name="hiredTo" defaultValue={value(filters, 'hiredTo')}/></FilterField>
        <FilterField label={tr('endDateFrom')} icon="◷"><input type="date" name="terminatedFrom" defaultValue={value(filters, 'terminatedFrom')}/></FilterField>
        <FilterField label={tr('endDateTo')} icon="◷"><input type="date" name="terminatedTo" defaultValue={value(filters, 'terminatedTo')}/></FilterField>
      </form>
    </FilterDrawer>;
  return <><button className="btn btn-lg btn-default app-filter-trigger bulk-direct-link bulk-filter-action" data-bulk-filter="true" type="button" onClick={() => setOpen(true)}><span className="btn-icon"><FilterIcon/></span><span className="app-filter-trigger-text">{tr('filters')}</span></button>{drawer}</>;
}
