"use client";

import {useTranslations} from 'next-intl';
import { useEffect, useState } from "react";
import CounterExpenseForm from "@/components/CounterExpenseForm";
import {useRouter} from "next/navigation";
import BulkExpensePaymentModal from "@/components/BulkExpensePaymentModal";
import ExpenseForm from "@/components/ExpenseForm";

type Option = { id: number; code?: string; name: string; icon?: string | null; isFallback?: boolean | null; kind?: string; systemRole?: string | null; isVatSettlementDefault?: boolean };
type SupplierOption = {
  id: number;
  businessName: string;
  alias?: string | null;
  email?: string | null;
  vatNumber?: string | null;
  iban?: string | null;
  pec?: string | null;
  taxCodeSdi?: string | null;
  internalNotes?: string | null;
  systemRole?: string | null;
  defaultExpenseCategoryId?: number | null;
  defaultVatRate?: string | number | null;
};
type EmployeeOption = { id: number; firstName: string; lastName: string; employeeCode?: string | null; status: "ACTIVE" | "INACTIVE" };

type EditExpense = {
  id: number;
  counterSnapshot?: string;
  expenseType?: "STANDARD" | "VAT_SETTLEMENT" | "COUNTER" | "TAX_CONTRIBUTION" | "PAYROLL";
  employeeId?: number | null;
  payrollNetAmount?: string | number | null;
  payrollExtraCompensation?: string | number | null;
  payrollGrossAmount?: string | number | null;
  payrollEmployerCost?: string | number | null;
  payrollPeriodStart?: string | Date | null;
  payrollPeriodEnd?: string | Date | null;
  affectsFiscalProfit?: boolean;
  receivedDate?: string | Date | null;
  dueDate?: string | Date | null;
  supplierId?: number | null;
  merchant?: string | null;
  categoryId?: number | null;
  description?: string | null;
  amount?: string | number | null;
  vatRate?: string | number | null;
  paymentStatus?: string | null;
  month?: number;
  year?: number;
  hasElectronicInvoice?: boolean;
  invoiceStatus?: string | null;
  invoicedAmount?: string | null;
  isDeclared?: boolean;
  isRecurring?: boolean;
  payments?: Array<{
    id?: number;
    paymentDate?: string | Date | null;
    channel?: string | null;
    paymentMethodId?: number | null;
    bankId?: number | null;
    amount?: string | number | null;
  }>;
  notes?: string | null;
};

type Props = {
  categories: Option[];
  banks: Option[];
  paymentMethods: Option[];
  suppliers: SupplierOption[];
  employees?: EmployeeOption[];
  listHref: string;
  formId?: string;
};

function selectedExpenseIdsFromBulk(formId: string) {
  const selected = Array.from(
    document.querySelectorAll<HTMLInputElement>(
      `input[form="${formId}"][name="ids"]:checked, form#${formId} input[name="ids"]:checked`
    )
  );
  return [...new Set(selected.map(input => Number(input.value)))]
    .filter(id => Number.isInteger(id) && id > 0);
}

export default function ExpenseEditModalController({ categories, banks, paymentMethods, suppliers, employees = [], listHref, formId = "expenseBulkForm" }: Props) {
  const tr = useTranslations('records');
  const [availableEmployees, setAvailableEmployees] = useState(employees);
  const router = useRouter();
  const [expense, setExpense] = useState<EditExpense | null>(null);
  const [mode, setMode] = useState<"accounting" | "edit" | "copy" | "payment">("edit");
  const [loadingId, setLoadingId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [bulkPaymentIds, setBulkPaymentIds] = useState<number[] | null>(null);

  useEffect(() => {
    if (availableEmployees.length) return;
    fetch('/api/employees', {cache: 'no-store'}).then(response => response.ok ? response.json() : []).then(setAvailableEmployees).catch(() => undefined);
  }, [availableEmployees.length]);

  async function openExpense(id: number, nextMode: "accounting" | "edit" | "copy" | "payment" = "edit") {
    setError("");
    setMode(nextMode);
    setLoadingId(id);

    try {
      const response = await fetch(`/api/expenses/${id}/edit-data`, { cache: "no-store" });
      if (!response.ok) throw new Error(tr('unableToLoadExpense'));
      const payload = await response.json();
      const loadedExpense = payload.expense as EditExpense;
      if (nextMode === "copy") {
        setExpense({
          ...loadedExpense,
          invoiceStatus: loadedExpense.invoiceStatus === "PARZIALE" ? "IN_ATTESA" : loadedExpense.invoiceStatus,
          invoicedAmount: null,
          receivedDate: loadedExpense.receivedDate,
          paymentStatus: "DA_PAGARE",
          payments: [],
        });
      } else {
        setExpense(nextMode === "accounting" ? {...loadedExpense, invoiceStatus: "RICEVUTA"} : loadedExpense);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('errorLoadingExpense'));
    } finally {
      setLoadingId(null);
    }
  }

  useEffect(() => {
    const handler = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;

      const editTrigger = target.closest<HTMLElement>("[data-expense-edit-id]");
      const copyTrigger = target.closest<HTMLElement>("[data-expense-copy-id]");
      const paymentTrigger = target.closest<HTMLElement>("[data-expense-payment-id], [data-bulk-add-payment]");
      const trigger = editTrigger ?? copyTrigger ?? paymentTrigger;
      if (!trigger) return;

      const nextMode = copyTrigger ? "copy" : paymentTrigger ? "payment" : "edit";
      let id = Number((copyTrigger ? copyTrigger.dataset.expenseCopyId : paymentTrigger ? paymentTrigger.dataset.expensePaymentId : editTrigger?.dataset.expenseEditId) || 0);
      if (!Number.isInteger(id) || id <= 0) {
        const selectedIds = selectedExpenseIdsFromBulk(formId);
        if (paymentTrigger && selectedIds.length > 1) {
          event.preventDefault();
          event.stopPropagation();
          event.stopImmediatePropagation();
          setBulkPaymentIds(selectedIds);
          return;
        }
        id = selectedIds.length === 1 ? selectedIds[0] : 0;
      }
      if (!Number.isInteger(id) || id <= 0) return;

      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      openExpense(id, nextMode);
    };

    document.addEventListener("click", handler, true);
    return () => document.removeEventListener("click", handler, true);
  }, [formId]);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{kind: string; id: number; formId?: string}>).detail;
      if (!detail) return;
      if (detail.kind !== "expenses" || detail.formId !== formId) return;
      if (!Number.isInteger(detail.id) || detail.id <= 0) return;
      void openExpense(detail.id, "accounting");
    };
    document.addEventListener('invoice-accounting-request', handler);
    return () => document.removeEventListener('invoice-accounting-request', handler);
  }, [formId]);

  return <>
    {bulkPaymentIds && <BulkExpensePaymentModal ids={bulkPaymentIds} banks={banks} methods={paymentMethods} onClose={() => setBulkPaymentIds(null)} onSaved={() => {setBulkPaymentIds(null); router.refresh();}}/>}
    {loadingId ? <div className="inline-modal-loading">{tr('loadingExpense')}{loadingId}…</div> : null}
    {error ? <div className="inline-modal-error">{error}</div> : null}

    {expense ? <div className="modal-backdrop app-form-modal edit-expense-client-modal app-wizard-modal" role="dialog" aria-modal="true" aria-label={mode === "copy" ? tr('copyExpense2', {v0: expense.id}) : mode === "payment" ? tr('enterPaymentForExpense', {v0: expense.id}) : tr('editExpense2', {v0: expense.id})} onMouseDown={() => setExpense(null)}>
      <div className="modal-card modal-card-wide app-wizard-modal-card" onMouseDown={(event) => event.stopPropagation()}>
        <div className="modal-title">
          <div>
            <h3>{mode === "copy" ? tr('copyExpense', {v0: expense.id}) : mode === "payment" ? tr('newPaymentExpense', {v0: expense.id}) : tr('editExpense3', {v0: expense.id})}</h3>
            <p className="muted">{mode === "copy" ? tr('theDetailsArePrefilledPaymentsAndPayment') : mode === "payment" ? tr('recordANewPaymentForThisExpense') : tr('updateDetailsAndPayments')}</p>
          </div>
          <button aria-label={tr('close')} className="btn btn-neutral btn-icon-only modal-close-button" type="button" onClick={() => setExpense(null)}><span className="btn-icon">×</span></button>
        </div>
        {expense.expenseType === 'COUNTER' && (mode === 'edit' || mode === 'copy') ? <CounterExpenseForm
          key={`${mode}-${expense.id}`} categories={categories} banks={banks} paymentMethods={paymentMethods}
          initialExpense={mode === 'copy' ? {...expense, id: undefined, payments: []} : expense}
          onCancel={() => setExpense(null)} onSaved={() => {setExpense(null); router.refresh();}} cancelHref={listHref}/>
        : <ExpenseForm
          key={`${mode}-${expense.id}`}
          title={mode === "copy" ? tr('newExpenseFromCopy') : tr('editExpense')}
          cancelHref={listHref}
          onCancel={() => setExpense(null)}
          submitLabel={mode === "accounting" ? tr('save') : mode === "copy" ? tr('createCopiedExpense') : mode === "payment" ? tr('savePayment') : tr('saveChanges')}
          action={mode === "accounting" ? `/api/expenses/bulk?returnTo=${encodeURIComponent(listHref)}` : mode === "copy" ? `/api/expenses?returnTo=${encodeURIComponent(listHref)}` : `/api/expenses/${expense.id}?returnTo=${encodeURIComponent(listHref)}`}
          categories={categories}
          banks={banks}
          paymentMethods={paymentMethods}
          suppliers={suppliers}
          employees={availableEmployees}
          initialExpense={expense}
          accountingOnly={mode === "accounting"}
          initialMobileStep={mode === "accounting" ? 5 : mode === "payment" ? 4 : 1}
          mobileStepOffset={1}
          openNewPayment={mode === "payment"}
        />}
      </div>
    </div> : null}
  </>;
}
