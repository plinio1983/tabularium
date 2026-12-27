'use client';

import LinkedListContextFields from '@/components/LinkedListContextFields';
import {prepareRecordFilterReset} from '@/lib/live-search';
import {resetRecordListHref} from '@/lib/linked-record-list';

import {accountingMonthRange} from '@/lib/period-selector';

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

const paymentStatusOptions = [
  ["with_payments", "Con pagamenti"],
  ["overdue", "Scaduto"],
  ["DA_PAGARE", "Non pagato"],
  ["COMPLETATO", "Completato"],
  ["PAGATO_PARZIALMENTE", "Pagato parzialmente"],
];

const invoiceStatusOptions = [
  ["received", "Fatture ricevute"],
  ["not_received", "Fatture non ricevute"],
  ["NON_PREVISTA", "Non prevista"],
  ["IN_ATTESA", "In attesa"],
  ["CONTESTAZIONE", "Contestazione"],
  ["PARZIALE", "Fatturato parzialmente"],
  ["RICEVUTA", "Emessa"],
];

const monthQuickOptions = [
  ["month_01", "Gennaio"],
  ["month_02", "Febbraio"],
  ["month_03", "Marzo"],
  ["month_04", "Aprile"],
  ["month_05", "Maggio"],
  ["month_06", "Giugno"],
  ["month_07", "Luglio"],
  ["month_08", "Agosto"],
  ["month_09", "Settembre"],
  ["month_10", "Ottobre"],
  ["month_11", "Novembre"],
  ["month_12", "Dicembre"],
];

const quarterQuickOptions = [
  ["quarter_1", "T.1 [ Gen - Mar ]"],
  ["quarter_2", "T.2 [ Apr - Giu ]"],
  ["quarter_3", "T.3 [ Lug - Set ]"],
  ["quarter_4", "T.4 [ Ott - Dic ]"],
];

const quickDateOptions = [
  ["all", "Tutti i periodi"],
  ["last_30_days", "Ultimi 30 giorni"],
  ["last_90_days", "Ultimi 90 giorni"],
  ["year_to_date", "Anno intero"],
  ...monthQuickOptions,
  ...quarterQuickOptions,
];

const quickBillingPeriodOptions = [
  ["this_month", "Mese in corso"],
  ["last_3_months", "Mese in corso e 2 precedenti"],
  ["year_to_date", "Anno intero"],
  ...monthQuickOptions,
  ...quarterQuickOptions,
];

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

  const drawer = <FilterDrawer open={open} onClose={() => setOpen(false)} title="Filtri spese"
    actions={<EntityFormActions layout="drawer" formId={formId} onCancel={() => setOpen(false)} submitLabel="Filtra" onReset={() => {
      const href = resetRecordListHref('/expenses', filters, listAction);
      prepareRecordFilterReset(href);
      setOpen(false);
      router.push(href);
    }}/>}>
      <form id={formId} key={JSON.stringify(filters)} className="record-filters recurring-drawer-filters record-styled-drawer-filters expense-drawer-filters" action="/expenses" method="get" onSubmit={handleFiltersSubmit} onChange={handleFiltersChange}>
        <LinkedListContextFields filters={filters}/>
        {inputDefault(filters, "accountingYear") && <FilterField label="Anno contabile" icon="▦">
          <input name="accountingYear" type="number" min="1" max="9999" defaultValue={inputDefault(filters, "accountingYear")}/>
        </FilterField>}
        <input type="hidden" name="mobileList" value={listAction ? "1" : ""}/>
        <input type="hidden" name="supplierQuick" value={inputDefault(filters, "supplierQuick")}/>
        <input type="hidden" name="mobileSort" value={inputDefault(filters, "mobileSort")}/>
        <fieldset className="filter-group filter-group-fiscal">
          <legend>Periodo fiscale</legend>
          <FilterField label="Periodo fiscale rapido" icon="▦"><select id="billingPeriodQuick" name="billingPeriodQuick" defaultValue={quickBillingPeriodFilter} onChange={handleBillingQuickChange}>
            <option value="">Periodo personalizzato</option>
            {quickBillingPeriodOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></FilterField>
          <FilterField label="Periodo fatturazione da" icon="◷"><input id="billingPeriodFrom" name="billingPeriodFrom" type="month" defaultValue={billingPeriodFromFilter} onChange={handleBillingPeriodInputChange} /></FilterField>
          <FilterField label="Periodo fatturazione a" icon="◷"><input id="billingPeriodTo" name="billingPeriodTo" type="month" defaultValue={billingPeriodToFilter} onChange={handleBillingPeriodInputChange} /></FilterField>
        </fieldset>

        <fieldset className="filter-group filter-group-order-date">
          <legend>Date ordine</legend>
          <FilterField label="Selezione rapida data" icon="⌁"><select id="dateQuick" name="dateQuick" defaultValue={quickDateFilter} onChange={handleOrderDateQuickChange}>
            <option value="">Periodo personalizzato</option>
            {quickDateOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></FilterField>
          <FilterField label="Data ordine da" icon="◷"><input id="orderDateFrom" name="orderDateFrom" type="date" defaultValue={orderDateFromDefault} onChange={handleOrderDateInputChange} /></FilterField>
          <FilterField label="Data ordine a" icon="◷"><input id="orderDateTo" name="orderDateTo" type="date" defaultValue={orderDateToDefault} onChange={handleOrderDateInputChange} /></FilterField>
        </fieldset>

        <FilterField label="Categoria" icon="◇"><select name="category" defaultValue={inputDefault(filters, "category")}>
          <option value="">Tutte</option>
          {categories.map(category => <option key={category.id} value={category.name}>{category.code} - {category.name}</option>)}
        </select></FilterField>

        <FilterField label="Tipo spesa" icon="●"><select name="expenseType" defaultValue={inputDefault(filters, "expenseType")}>
          <option value="">Tutte</option>
          <option value="single">Singola</option>
          <option value="recurring">Ricorrente</option>
          <option value="vat_settlement">Saldo IVA</option>
          <option value="tax_contribution">Imposte - non IVA</option>
          <option value="payroll">Stipendio</option>
          <option value="counter">Banco</option>
        </select></FilterField>

        <SupplierFilterInput employees={employees} initialValue={inputDefault(filters, "merchant")} />
        <FilterField label="Descrizione" icon="≡"><input name="product" defaultValue={inputDefault(filters, "product")} /></FilterField>
        <FilterField label="Importo" icon="€"><input name="amount" inputMode="decimal" defaultValue={inputDefault(filters, "amount")} /></FilterField>

        <FilterField label="Stato pagamento" icon="✓"><select name="paymentStatus" defaultValue={inputDefault(filters, "paymentStatus")}>
          <option value="">Tutti</option>
          {paymentStatusOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></FilterField>

        <FilterField label="Residuo" icon="◐"><select name="residual" defaultValue={inputDefault(filters, "residual")}>
          <option value="">Tutti</option>
          <option value="open">Con residuo</option>
          <option value="closed">Saldato</option>
        </select></FilterField>

        <FilterField label="Fattura elettronica" icon="▤"><select name="electronicInvoice" defaultValue={inputDefault(filters, "electronicInvoice")}>
          <option value="">Tutte</option>
          <option value="yes">Si</option>
          <option value="no">No</option>
        </select></FilterField>

        <FilterField label="Stato fattura" icon="▣"><select name="invoiceStatus" defaultValue={inputDefault(filters, "invoiceStatus") || inputDefault(filters, "invoiceStatusMode")}>
          <option value="">Tutti</option>
          {invoiceStatusOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></FilterField>

        <FilterField label="Incidenza utile fiscale" icon="%"><select name="declared" defaultValue={inputDefault(filters, "declared")}>
          <option value="">Tutte</option>
          <option value="yes">Incide</option>
          <option value="no">Non incide</option>
          {inputDefault(filters, 'declared') === 'undeclared' && <option value="undeclared">Spese non dichiarate</option>}
        </select></FilterField>

        <FilterField label="Allegati" icon="⌕"><select name="attachments" defaultValue={inputDefault(filters, "attachments")}>
          <option value="">Tutti</option>
          <option value="with">Con allegati</option>
          <option value="without">Senza allegati</option>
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
      aria-label="Filtri"
    >
      <span className="btn-icon"><FilterIcon /></span> <span className="app-filter-trigger-text">Filtri</span>
    </button>
    {drawer}
  </>;
}
