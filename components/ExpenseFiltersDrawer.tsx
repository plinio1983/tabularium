'use client';

import {accountingMonthRange, recordPeriodOptions} from '@/lib/period-selector';
import {useTranslations} from 'next-intl';
import LinkedListContextFields from '@/components/LinkedListContextFields';
import {prepareRecordFilterReset} from '@/lib/live-search';
import {resetRecordListHref} from '@/lib/linked-record-list';


import { useId, useState, type ReactNode } from "react";
import FilterDrawer from "./FilterDrawer";
import EntityFormActions from "./EntityFormActions";
import {useRouter} from "next/navigation";
import FilterIcon from "@/components/FilterIcon";
import {useCompanyTimeZone} from '@/components/CompanyTimeZoneProvider';
import {civilDateInTimeZone} from '@/lib/company-time';
import SupplierFilterInput, {type EmployeeFilterOption} from "@/components/SupplierFilterInput";

type CategoryOption = { id: number; code: string; name: string; icon?: string | null };

type Props = {
  filters: Record<string, string | string[] | undefined>;
  categories: CategoryOption[];
  employees: EmployeeFilterOption[];
  quickDateFilter: string;
  orderDateFromDefault: string;
  orderDateToDefault: string;
  quickBillingPeriodFilter: string;
  billingPeriodFromFilter: string;
  billingPeriodToFilter: string;
  listAction?: boolean;
};

function inputDefault(filters: Record<string, string | string[] | undefined>, key: string) {
  const value = filters[key];
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function FilterField({label, icon, children}: {label: string; icon: string; children: ReactNode}) {
  return <div className="app-form-field record-filter-field">
    <span className="app-form-field-label"><span className="app-form-field-icon" aria-hidden="true">{icon}</span>{label}</span>
    {children}
  </div>;
}

function monthInputValue(year: number, monthIndex: number) {
  const date = new Date(year, monthIndex, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function dateInputValue(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function quickBillingPeriodRange(value: string, now: Date) {
  const calendarMonths = accountingMonthRange(value === 'last_30_days' ? 'this_month' : value === 'last_90_days' ? 'last_3_months' : value, now);
  if (calendarMonths) return calendarMonths;
  const year = now.getFullYear();
  const month = now.getMonth();
  const currentQuarter = Math.floor(month / 3);
  const monthMatch = value.match(/^month_(\d{2})$/);
  const quarterMatch = value.match(/^quarter_(\d)$/);

  if (monthMatch) {
    const selectedMonth = Number(monthMatch[1]) - 1;
    return { from: monthInputValue(year, selectedMonth), to: monthInputValue(year, selectedMonth) };
  }
  if (quarterMatch) {
    const quarter = Number(quarterMatch[1]) - 1;
    return { from: monthInputValue(year, quarter * 3), to: monthInputValue(year, quarter * 3 + 2) };
  }
  if (value === "year_to_date") return { from: monthInputValue(year, 0), to: monthInputValue(year, 11) };
  return null;
}

function quickOrderDateRange(value: string, now: Date) {
  if (value === 'all') return {from: '', to: ''};
  const year = now.getFullYear();
  const month = now.getMonth();
  const currentQuarter = Math.floor(month / 3);
  const monthMatch = value.match(/^month_(\d{2})$/);
  const quarterMatch = value.match(/^quarter_(\d)$/);
  const quarterRange = (quarter: number) => ({
    from: dateInputValue(new Date(year, quarter * 3, 1)),
    to: dateInputValue(new Date(year, quarter * 3 + 3, 0)),
  });

  if (value === "last_30_days" || value === "last_90_days") {
    const days = value === "last_30_days" ? 30 : 90;
    return { from: dateInputValue(new Date(year, month, now.getDate() - (days - 1))), to: dateInputValue(now) };
  }

  if (monthMatch) {
    const selectedMonth = Number(monthMatch[1]) - 1;
    return { from: dateInputValue(new Date(year, selectedMonth, 1)), to: dateInputValue(new Date(year, selectedMonth + 1, 0)) };
  }
  if (quarterMatch) return quarterRange(Number(quarterMatch[1]) - 1);
  if (value === "current_quarter") return quarterRange(currentQuarter);
  if (value === "previous_quarter") return currentQuarter > 0 ? quarterRange(currentQuarter - 1) : {
    from: dateInputValue(new Date(year - 1, 9, 1)),
    to: dateInputValue(new Date(year - 1, 12, 0)),
  };
  if (value === "year_to_date") return { from: dateInputValue(new Date(year, 0, 1)), to: dateInputValue(new Date(year, 11, 31)) };
  return null;
}

export default function ExpenseFiltersDrawer({
  filters,
  categories,
  employees,
  quickDateFilter,
  orderDateFromDefault,
  orderDateToDefault,
  quickBillingPeriodFilter,
  billingPeriodFromFilter,
  billingPeriodToFilter,
  listAction = false,
}: Props) {
  const tr = useTranslations('records');
  const paymentStatusOptions = [
    ["with_payments", tr('withPayments')],
    ["overdue", tr('overdue')],
    ["DA_PAGARE", tr('unpaid')],
    ["COMPLETATO", tr('completed')],
    ["PAGATO_PARZIALMENTE", tr('partiallyPaid')],
  ];
  const invoiceStatusOptions = [
    ["received", tr('invoicesReceived')],
    ["not_received", tr('invoicesNotReceived')],
    ["NON_PREVISTA", tr('notRequired')],
    ["IN_ATTESA", tr('pending')],
    ["CONTESTAZIONE", tr('disputed')],
    ["PARZIALE", tr('partiallyInvoiced')],
    ["RICEVUTA", tr('issued')],
  ];
  const {quickDateOptions, quickBillingPeriodOptions} = recordPeriodOptions(tr, 'expense');
  const timeZone = useCompanyTimeZone();
  const companyNow = civilDateInTimeZone(timeZone);
  const [open, setOpen] = useState(false);
  const formId = useId();
  const router = useRouter();

  function handleFiltersSubmit(event: React.FormEvent<HTMLFormElement>) {
    const form = event.currentTarget;
    const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | null;

    const billingPeriodQuick = field("billingPeriodQuick");
    const billingPeriodFrom = field("billingPeriodFrom");
    const billingPeriodTo = field("billingPeriodTo");
    const dateQuick = field("dateQuick");
    const orderDateFrom = field("orderDateFrom");
    const orderDateTo = field("orderDateTo");

    const hasBillingPeriod = Boolean(billingPeriodFrom?.value || billingPeriodTo?.value);
    const hasOrderDate = Boolean(orderDateFrom?.value || orderDateTo?.value);

    if (hasBillingPeriod) {
      if (billingPeriodQuick) billingPeriodQuick.value = "";
      if (dateQuick) dateQuick.value = "";
      if (orderDateFrom) orderDateFrom.value = "";
      if (orderDateTo) orderDateTo.value = "";
    } else if (hasOrderDate) {
      if (dateQuick) dateQuick.value = "";
      if (billingPeriodQuick) billingPeriodQuick.value = "";
      if (billingPeriodFrom) billingPeriodFrom.value = "";
      if (billingPeriodTo) billingPeriodTo.value = "";
    }
  }

  function clearFields(form: HTMLFormElement, names: string[]) {
    names.forEach((name) => {
      const field = form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | null;
      if (field) field.value = "";
    });
  }

  function handleFiltersChange(event: React.ChangeEvent<HTMLFormElement>) {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) && !(target instanceof HTMLSelectElement)) return;
    const form = event.currentTarget;
    const billingNames = ["billingPeriodQuick", "billingPeriodFrom", "billingPeriodTo"];
    const dateNames = ["dateQuick", "orderDateFrom", "orderDateTo"];

    if (billingNames.includes(target.name)) {
      clearFields(form, dateNames);
      if (target.name !== "billingPeriodQuick") clearFields(form, ["billingPeriodQuick"]);
    } else if (dateNames.includes(target.name)) {
      clearFields(form, billingNames);
      if (target.name !== "dateQuick") clearFields(form, ["dateQuick"]);
    }
  }

  function handleBillingQuickChange(event: React.ChangeEvent<HTMLSelectElement>) {
    const form = event.currentTarget.form;
    if (!form) return;
    const range = quickBillingPeriodRange(event.currentTarget.value, companyNow);
    if (!range) return;
    const from = form.elements.namedItem("billingPeriodFrom") as HTMLInputElement | null;
    const to = form.elements.namedItem("billingPeriodTo") as HTMLInputElement | null;
    if (from) from.value = range.from;
    if (to) to.value = range.to;
    clearFields(form, ["orderDateFrom", "orderDateTo", "dateQuick"]);
  }

  function handleOrderDateQuickChange(event: React.ChangeEvent<HTMLSelectElement>) {
    const form = event.currentTarget.form;
    if (!form) return;
    const range = quickOrderDateRange(event.currentTarget.value, companyNow);
    if (!range) return;
    const from = form.elements.namedItem("orderDateFrom") as HTMLInputElement | null;
    const to = form.elements.namedItem("orderDateTo") as HTMLInputElement | null;
    if (from) from.value = range.from;
    if (to) to.value = range.to;
    clearFields(form, ["billingPeriodFrom", "billingPeriodTo", "billingPeriodQuick"]);
  }

  function handleBillingPeriodInputChange(event: React.ChangeEvent<HTMLInputElement>) {
    const form = event.currentTarget.form;
    if (!form) return;
    clearFields(form, ["billingPeriodQuick", "orderDateFrom", "orderDateTo", "dateQuick"]);
  }

  function handleOrderDateInputChange(event: React.ChangeEvent<HTMLInputElement>) {
    const form = event.currentTarget.form;
    if (!form) return;
    clearFields(form, ["dateQuick", "billingPeriodFrom", "billingPeriodTo", "billingPeriodQuick"]);
  }

  const drawer = <FilterDrawer open={open} onClose={() => setOpen(false)} title={tr('expenseFilters')}
    actions={<EntityFormActions layout="drawer" formId={formId} onCancel={() => setOpen(false)} submitLabel={tr('filter')} onReset={() => {
      const href = resetRecordListHref('/expenses', filters, listAction);
      prepareRecordFilterReset(href);
      setOpen(false);
      router.push(href);
    }}/>}>
      <form id={formId} key={JSON.stringify(filters)} className="record-filters recurring-drawer-filters record-styled-drawer-filters expense-drawer-filters" action="/expenses" method="get" onSubmit={handleFiltersSubmit} onChange={handleFiltersChange}>
        <LinkedListContextFields filters={filters}/>
        {inputDefault(filters, "accountingYear") && <FilterField label={tr('accountingYear')} icon="▦">
          <input name="accountingYear" type="number" min="1" max="9999" defaultValue={inputDefault(filters, "accountingYear")}/>
        </FilterField>}
        <input type="hidden" name="mobileList" value={listAction ? "1" : ""}/>
        <input type="hidden" name="supplierQuick" value={inputDefault(filters, "supplierQuick")}/>
        <input type="hidden" name="mobileSort" value={inputDefault(filters, "mobileSort")}/>
        <fieldset className="filter-group filter-group-fiscal">
          <legend>{tr('taxPeriod')}</legend>
          <FilterField label={tr('quickTaxPeriod')} icon="▦"><select id="billingPeriodQuick" name="billingPeriodQuick" defaultValue={quickBillingPeriodFilter} onChange={handleBillingQuickChange}>
            <option value="">{tr('customPeriod')}</option>
            {quickBillingPeriodOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></FilterField>
          <FilterField label={tr('billingPeriodFrom2')} icon="◷"><input id="billingPeriodFrom" name="billingPeriodFrom" type="month" defaultValue={billingPeriodFromFilter} onChange={handleBillingPeriodInputChange} /></FilterField>
          <FilterField label={tr('billingPeriodTo2')} icon="◷"><input id="billingPeriodTo" name="billingPeriodTo" type="month" defaultValue={billingPeriodToFilter} onChange={handleBillingPeriodInputChange} /></FilterField>
        </fieldset>

        <fieldset className="filter-group filter-group-order-date">
          <legend>{tr('orderDates')}</legend>
          <FilterField label={tr('quickDateSelection')} icon="⌁"><select id="dateQuick" name="dateQuick" defaultValue={quickDateFilter} onChange={handleOrderDateQuickChange}>
            <option value="">{tr('customPeriod')}</option>
            {quickDateOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></FilterField>
          <FilterField label={tr('orderDateFrom')} icon="◷"><input id="orderDateFrom" name="orderDateFrom" type="date" defaultValue={orderDateFromDefault} onChange={handleOrderDateInputChange} /></FilterField>
          <FilterField label={tr('orderDateTo')} icon="◷"><input id="orderDateTo" name="orderDateTo" type="date" defaultValue={orderDateToDefault} onChange={handleOrderDateInputChange} /></FilterField>
        </fieldset>

        <FilterField label={tr('category')} icon="◇"><select name="category" defaultValue={inputDefault(filters, "category")}>
          <option value="">{tr('all2')}</option>
          {categories.map(category => <option key={category.id} value={category.name}>{category.code} - {category.name}</option>)}
        </select></FilterField>

        <FilterField label={tr('expenseType')} icon="●"><select name="expenseType" defaultValue={inputDefault(filters, "expenseType")}>
          <option value="">{tr('all2')}</option>
          <option value="single">{tr('oneOff')}</option>
          <option value="recurring">{tr('recurring')}</option>
          <option value="vat_settlement">{tr('vatSettlement')}</option>
          <option value="tax_contribution">{tr('taxesAndContributions')}</option>
          <option value="payroll">{tr('salary')}</option>
          <option value="counter">{tr('counter')}</option>
        </select></FilterField>

        <SupplierFilterInput employees={employees} initialValue={inputDefault(filters, "merchant")} />
        <FilterField label={tr('description')} icon="≡"><input name="product" defaultValue={inputDefault(filters, "product")} /></FilterField>
        <FilterField label={tr('amount')} icon="€"><input name="amount" inputMode="decimal" defaultValue={inputDefault(filters, "amount")} /></FilterField>

        <FilterField label={tr('paymentStatus')} icon="✓"><select name="paymentStatus" defaultValue={inputDefault(filters, "paymentStatus")}>
          <option value="">{tr('all')}</option>
          {paymentStatusOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></FilterField>

        <FilterField label={tr('remaining')} icon="◐"><select name="residual" defaultValue={inputDefault(filters, "residual")}>
          <option value="">{tr('all')}</option>
          <option value="open">{tr('withBalanceDue')}</option>
          <option value="closed">{tr('settled')}</option>
        </select></FilterField>

        <FilterField label={tr('electronicInvoice')} icon="▤"><select name="electronicInvoice" defaultValue={inputDefault(filters, "electronicInvoice")}>
          <option value="">{tr('all2')}</option>
          <option value="yes">{tr('yes')}</option>
          <option value="no">{tr('no')}</option>
        </select></FilterField>

        <FilterField label={tr('invoiceStatus')} icon="▣"><select name="invoiceStatus" defaultValue={inputDefault(filters, "invoiceStatus") || inputDefault(filters, "invoiceStatusMode")}>
          <option value="">{tr('all')}</option>
          {invoiceStatusOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></FilterField>

        <FilterField label={tr('impactOnTaxableProfit')} icon="%"><select name="declared" defaultValue={inputDefault(filters, "declared")}>
          <option value="">{tr('all2')}</option>
          <option value="yes">{tr('included')}</option>
          <option value="no">{tr('excluded')}</option>
          {inputDefault(filters, 'declared') === 'undeclared' && <option value="undeclared">{tr('undeclaredExpenses')}</option>}
        </select></FilterField>

        <FilterField label={tr('attachments')} icon="⌕"><select name="attachments" defaultValue={inputDefault(filters, "attachments")}>
          <option value="">{tr('all')}</option>
          <option value="with">{tr('withAttachments')}</option>
          <option value="without">{tr('withoutAttachments')}</option>
        </select></FilterField>

      </form>
    </FilterDrawer>;

  return <>
    <button
      className={`btn btn-lg btn-default app-filter-trigger${listAction ? " bulk-direct-link bulk-filter-action" : ""}`}
      type="button"
      onClick={() => setOpen(true)}
      data-period-filter-source={!listAction ? "expense" : undefined}
      data-bulk-filter={listAction ? "true" : undefined}
      aria-label={tr('filters')}
    >
      <span className="btn-icon"><FilterIcon /></span> <span className="app-filter-trigger-text">{tr('filters')}</span>
    </button>
    {drawer}
  </>;
}
