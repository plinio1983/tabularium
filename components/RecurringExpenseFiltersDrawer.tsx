"use client";

import {useTranslations} from 'next-intl';
import { useId, useState, type ReactNode } from "react";
import FilterDrawer from "./FilterDrawer";
import EntityFormActions from "./EntityFormActions";
import {useRouter} from "next/navigation";
import FilterIcon from "@/components/FilterIcon";

type Option = { id: number; name: string; icon?: string | null };

type Props = {
  filters: Record<string, string | string[] | undefined>;
  categories: Option[];
  banks: Option[];
  paymentMethods: Option[];
};

function inputDefault(filters: Record<string, string | string[] | undefined>, key: string) {
  const value = filters[key];
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function FilterField({label, icon, children}: {label: string; icon: string; children: ReactNode}) {
  return <label className="app-form-field record-filter-field">
    <span className="app-form-field-label"><span className="app-form-field-icon" aria-hidden="true">{icon}</span>{label}</span>
    {children}
  </label>;
}

export default function RecurringExpenseFiltersDrawer({ filters, categories, banks, paymentMethods }: Props) {
  const tr = useTranslations('records');
  const cadenceOptions = [
    ["WEEKLY", tr('weekly')], ["MONTHLY", tr('monthly')],
    ["EVERY_2_MONTHS", tr('every2Months')],
    ["EVERY_3_MONTHS", tr('every3Months')],
    ["EVERY_6_MONTHS", tr('every6Months')],
    ["YEARLY", tr('yearly')],
    ["EVERY_2_YEARS", tr('every2Years')],
  ];
  const billingOptions = [
    ["SAME_MONTH", tr('sameMonth')],
    ["NEXT_MONTH", tr('nextMonth')],
  ];
  const [open, setOpen] = useState(false);
  const formId = useId();
  const router = useRouter();

  return <>
    <button className="btn btn-lg btn-default app-filter-trigger bulk-direct-link bulk-filter-action" data-bulk-filter="true" type="button" onClick={() => setOpen(true)}>
      <span className="btn-icon"><FilterIcon /></span> <span className="app-filter-trigger-text">{tr('filters')}</span>
    </button>

    <FilterDrawer open={open} onClose={() => setOpen(false)} title={tr('recurringExpenseFilters')} panelClassName="record-filter-drawer-panel"
      actions={<EntityFormActions layout="drawer" formId={formId} onCancel={() => setOpen(false)} submitLabel={tr('filter')} onReset={() => {setOpen(false); router.push('/recurring-expenses');}}/>}>
      <form id={formId} key={JSON.stringify(filters)} className="record-filters recurring-drawer-filters record-styled-drawer-filters" action="/recurring-expenses" method="get">
        <input type="hidden" name="search" value={inputDefault(filters, 'search')}/>
        <FilterField label={tr('supplierMerchant')} icon="◇">
          <input name="merchant" defaultValue={inputDefault(filters, "merchant")} placeholder={tr('supplierName')} />
        </FilterField>

        <FilterField label={tr('description')} icon="≡">
          <input name="description" defaultValue={inputDefault(filters, "description")} placeholder={tr('recurrenceDescription')} />
        </FilterField>

        <FilterField label={tr('category')} icon="◇">
          <select name="categoryId" defaultValue={inputDefault(filters, "categoryId")}>
            <option value="">{tr('all2')}</option>
            {categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
        </FilterField>

        <FilterField label={tr('status')} icon="●">
          <select name="isActive" defaultValue={inputDefault(filters, "isActive")}>
            <option value="">{tr('all2')}</option>
            <option value="true">{tr('active')}</option>
            <option value="false">{tr('disabled2')}</option>
          </select>
        </FilterField>

        <FilterField label={tr('frequency')} icon="↻">
          <select name="cadence" defaultValue={inputDefault(filters, "cadence")}>
            <option value="">{tr('all2')}</option>
            {cadenceOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </FilterField>

        <FilterField label={tr('billingPeriod2')} icon="▦">
          <select name="billingPeriodMode" defaultValue={inputDefault(filters, "billingPeriodMode")}>
            <option value="">{tr('all')}</option>
            {billingOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </FilterField>

        <FilterField label={tr('paymentChannel')} icon="◉">
          <select name="paymentMethodId" defaultValue={inputDefault(filters, "paymentMethodId")}>
            <option value="">{tr('all')}</option>
            {paymentMethods.map(value => <option key={value.id} value={value.id}>{value.icon ?? '  •  '} {value.name}</option>)}
          </select>
        </FilterField>

        <FilterField label={tr('bank')} icon="▣">
          <select name="bankId" defaultValue={inputDefault(filters, "bankId")}>
            <option value="">{tr('all2')}</option>
            {banks.map(bank => <option key={bank.id} value={bank.id}>{bank.icon ?? '  •  '} {bank.name}</option>)}
          </select>
        </FilterField>

        <FilterField label={tr('minimumAmount')} icon="€">
          <input name="amountMin" inputMode="decimal" defaultValue={inputDefault(filters, "amountMin")} placeholder="0,00" />
        </FilterField>

        <FilterField label={tr('maximumAmount')} icon="€">
          <input name="amountMax" inputMode="decimal" defaultValue={inputDefault(filters, "amountMax")} placeholder="500,00" />
        </FilterField>

      </form>
    </FilterDrawer>
  </>;
}
