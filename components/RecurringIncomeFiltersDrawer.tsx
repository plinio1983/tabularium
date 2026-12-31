'use client';

import {useTranslations} from 'next-intl';
import {useId, useState, type ReactNode} from 'react';
import FilterDrawer from "./FilterDrawer";
import EntityFormActions from "./EntityFormActions";
import {useRouter} from "next/navigation";
import FilterIcon from '@/components/FilterIcon';

type Filters = Record<string, string | string[] | undefined>;

function FilterField({label, icon, children}: {label: string; icon: string; children: ReactNode}) {
  return <label className="app-form-field record-filter-field">
    <span className="app-form-field-label"><span className="app-form-field-icon" aria-hidden="true">{icon}</span>{label}</span>
    {children}
  </label>;
}

export default function RecurringIncomeFiltersDrawer({filters}: {filters: Filters}) {
  const tr = useTranslations('records');
  const cadenceOptions = [
    ['WEEKLY', tr('weekly')], ['MONTHLY', tr('monthly')], ['EVERY_2_MONTHS', tr('every2Months')],
    ['EVERY_3_MONTHS', tr('every3Months')], ['EVERY_6_MONTHS', tr('every6Months')],
    ['YEARLY', tr('yearly')], ['EVERY_2_YEARS', tr('every2Years')],
  ];
  const [open, setOpen] = useState(false);
  const formId = useId();
  const router = useRouter();
  const value = (key: string) => {
    const item = filters[key];
    return Array.isArray(item) ? item[0] ?? '' : item ?? '';
  };

  return <>
    <button className="btn btn-lg btn-default app-filter-trigger bulk-direct-link bulk-filter-action" data-bulk-filter="true" type="button" onClick={() => setOpen(true)}>
      <span className="btn-icon"><FilterIcon/></span><span className="app-filter-trigger-text">{tr('filters')}</span>
    </button>
    <FilterDrawer open={open} onClose={() => setOpen(false)} title={tr('recurringIncomeFilters')} panelClassName="record-filter-drawer-panel"
      actions={<EntityFormActions layout="drawer" formId={formId} onCancel={() => setOpen(false)} submitLabel={tr('filter')} onReset={() => {setOpen(false); router.push('/recurring-incomes');}}/>}>
      <form id={formId} key={JSON.stringify(filters)} className="record-filters recurring-drawer-filters record-styled-drawer-filters" action="/recurring-incomes" method="get">
        <input type="hidden" name="search" value={value('search')}/>
        {value('mobileSort') ? <input type="hidden" name="mobileSort" value={value('mobileSort')}/> : null}
        <FilterField label={tr('customer')} icon="◇">
          <input name="customer" defaultValue={value('customer')} placeholder={tr('customerName')}/>
        </FilterField>
        <FilterField label={tr('description')} icon="≡">
          <input name="description" defaultValue={value('description')} placeholder={tr('recurrenceDescription')}/>
        </FilterField>
        <FilterField label={tr('status')} icon="●">
          <select name="isActive" defaultValue={value('isActive')}><option value="">{tr('all')}</option><option value="true">{tr('active2')}</option><option value="false">{tr('disabled3')}</option></select>
        </FilterField>
        <FilterField label={tr('frequency')} icon="↻">
          <select name="cadence" defaultValue={value('cadence')}><option value="">{tr('all2')}</option>{cadenceOptions.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
        </FilterField>
        <FilterField label={tr('incomingPayment')} icon="◉">
          <select name="isAutomaticCredit" defaultValue={value('isAutomaticCredit')}><option value="">{tr('all')}</option><option value="true">{tr('automatic')}</option><option value="false">{tr('manual')}</option></select>
        </FilterField>
      </form>
    </FilterDrawer>
  </>;
}
