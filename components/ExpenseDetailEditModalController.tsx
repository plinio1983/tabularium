"use client";

import {useTranslations} from 'next-intl';
import { useEffect, useState } from "react";
import CounterExpenseForm from "@/components/CounterExpenseForm";
import {useRouter} from "next/navigation";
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
  receivedDate?: string | Date | null;
  dueDate?: string | Date | null;
  supplierId?: number | null;
  employeeId?: number | null;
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
  expenseType?: "STANDARD" | "VAT_SETTLEMENT" | "COUNTER" | "TAX_CONTRIBUTION" | "PAYROLL";
  payrollNetAmount?: string | number | null;
  payrollExtraCompensation?: string | number | null;
  payrollGrossAmount?: string | number | null;
  payrollEmployerCost?: string | number | null;
  payrollPeriodStart?: string | Date | null;
  payrollPeriodEnd?: string | Date | null;
  affectsFiscalProfit?: boolean;
  notes?: string | null;
  attachments?: Array<{
    id: number;
    originalName: string;
    sizeBytes?: number | null;
    type: "INVOICE" | "DOCUMENT" | "PAYMENT_RECEIPT";
  }>;
  payments?: Array<{
    id?: number;
    paymentDate?: string | Date | null;
    channel?: string | null;
    paymentMethodId?: number | null;
    bankId?: number | null;
    amount?: string | number | null;
  }>;
};

type Props = {
  categories: Option[];
  banks: Option[];
  paymentMethods: Option[];
  suppliers: SupplierOption[];
  employees?: EmployeeOption[];
  returnTo: string;
};

export default function ExpenseDetailEditModalController({ categories, banks, paymentMethods, suppliers, employees = [], returnTo }: Props) {
  const tr = useTranslations('records');
  const [availableEmployees, setAvailableEmployees] = useState(employees);
  const router = useRouter();
  const [expense, setExpense] = useState<EditExpense | null>(null);
  const [mode, setMode] = useState<"accounting" | "edit" | "copy" | "payment" | "payment-edit" | "attachments">("edit");
  const [targetPaymentId, setTargetPaymentId] = useState<number | null>(null);
  const [loadingId, setLoadingId] = useState<number | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (availableEmployees.length) return;
    fetch('/api/employees', {cache: 'no-store'}).then(response => response.ok ? response.json() : []).then(setAvailableEmployees).catch(() => undefined);
  }, [availableEmployees.length]);

  async function openExpense(
    id: number,
    nextMode: "accounting" | "edit" | "copy" | "payment" | "payment-edit" | "attachments" = "edit",
    paymentId: number | null = null,
  ) {
    setError("");
    setMode(nextMode);
    setTargetPaymentId(paymentId);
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
      const accountingTrigger = target?.closest<HTMLElement>('[data-expense-accounting-id]');
      if (accountingTrigger) {
        const id = Number(accountingTrigger.dataset.expenseAccountingId);
        if (!Number.isInteger(id) || id <= 0) return;
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        void openExpense(id, 'accounting');
        return;
      }
      const editTrigger = target?.closest<HTMLElement>("[data-expense-detail-edit-id]");
      const detailCopyTrigger = target?.closest<HTMLElement>("[data-expense-detail-copy-id]");
      const genericCopyTrigger = target?.closest<HTMLElement>("[data-expense-copy-id]");
      const paymentTrigger = target?.closest<HTMLElement>("[data-expense-detail-payment-id]");
      const paymentEditTrigger = target?.closest<HTMLElement>("[data-expense-detail-payment-edit-id]");
      const attachmentsTrigger = target?.closest<HTMLElement>("[data-expense-detail-attachments-id]");
      const copyTrigger = detailCopyTrigger ?? genericCopyTrigger;
      const trigger = editTrigger ?? copyTrigger ?? paymentTrigger ?? paymentEditTrigger ?? attachmentsTrigger;
      if (!trigger) return;

      const nextMode = copyTrigger
        ? "copy"
        : paymentTrigger
          ? "payment"
          : paymentEditTrigger
            ? "payment-edit"
            : attachmentsTrigger
              ? "attachments"
              : "edit";
      const id = Number(paymentEditTrigger
        ? paymentEditTrigger.dataset.expenseId
        : copyTrigger
        ? (detailCopyTrigger?.dataset.expenseDetailCopyId ?? genericCopyTrigger?.dataset.expenseCopyId)
        : paymentTrigger
          ? paymentTrigger.dataset.expenseDetailPaymentId
          : attachmentsTrigger
            ? attachmentsTrigger.dataset.expenseDetailAttachmentsId
            : editTrigger?.dataset.expenseDetailEditId);
      if (!Number.isInteger(id) || id <= 0) return;
      const paymentId = paymentEditTrigger
        ? Number(paymentEditTrigger.dataset.expenseDetailPaymentEditId)
        : null;
      if (paymentEditTrigger && (!Number.isInteger(paymentId) || Number(paymentId) <= 0)) return;

      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      openExpense(id, nextMode, paymentId);
    };

    document.addEventListener("click", handler, true);
    return () => document.removeEventListener("click", handler, true);
  }, []);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{kind: string; id: number; formId?: string}>).detail;
      if (!detail) return;
      if (detail.kind !== "expenses" || detail.formId) return;
      if (!Number.isInteger(detail.id) || detail.id <= 0) return;
      void openExpense(detail.id, "accounting");
    };
    document.addEventListener('invoice-accounting-request', handler);
    return () => document.removeEventListener('invoice-accounting-request', handler);
  }, []);

  return <>
    {loadingId ? <div className="inline-modal-loading">{tr('loadingExpense')}{loadingId}…</div> : null}
    {error ? <div className="inline-modal-error">{error}</div> : null}

    {expense ? <div className="modal-backdrop app-form-modal edit-expense-client-modal app-wizard-modal" role="dialog" aria-modal="true" aria-label={mode === "copy" ? tr('copyExpense2', {v0: expense.id}) : mode === "payment" ? tr('enterPaymentForExpense', {v0: expense.id}) : mode === "payment-edit" ? tr('editPaymentForExpense', {v0: expense.id}) : mode === "attachments" ? tr('editAttachmentsForExpense', {v0: expense.id}) : tr('editExpense2', {v0: expense.id})} onMouseDown={() => setExpense(null)}>
      <div className="modal-card modal-card-wide app-wizard-modal-card" onMouseDown={(event) => event.stopPropagation()}>
        <div className="modal-title">
          <div>
            <h3>{mode === "copy" ? tr('copyExpense', {v0: expense.id}) : mode === "payment" ? tr('newPaymentExpense', {v0: expense.id}) : mode === "payment-edit" ? tr('editPaymentExpense', {v0: expense.id}) : mode === "attachments" ? tr('editAttachmentsExpense', {v0: expense.id}) : tr('editExpense3', {v0: expense.id})}</h3>
            <p className="muted">{mode === "copy" ? tr('theDetailsArePrefilledPaymentsAndPayment') : mode === "payment" ? tr('recordANewPaymentForThisExpense') : mode === "payment-edit" ? tr('updateTheSelectedPayment') : mode === "attachments" ? tr('addOrUpdateExpenseAttachments') : tr('updateDetailsPaymentsAndAttachments')}</p>
          </div>
          <button aria-label={tr('close')} className="btn btn-neutral btn-icon-only modal-close-button" type="button" onClick={() => setExpense(null)}><span className="btn-icon">×</span></button>
        </div>
        {expense.expenseType === 'COUNTER' && (mode === 'edit' || mode === 'copy') ? <CounterExpenseForm
          key={`${mode}-${expense.id}`} categories={categories} banks={banks} paymentMethods={paymentMethods}
          initialExpense={mode === 'copy' ? {...expense, id: undefined, payments: []} : expense}
          onCancel={() => setExpense(null)} onSaved={() => {setExpense(null); router.refresh();}} cancelHref={returnTo}/>
        : <ExpenseForm
          key={`${mode}-${expense.id}-${targetPaymentId ?? "none"}`}
          title={mode === "copy" ? tr('newExpenseFromCopy') : tr('editExpense')}
          cancelHref={returnTo}
          onCancel={() => setExpense(null)}
          onDeletePayment={mode === "payment-edit" ? async (paymentId) => {
            const form = new FormData();
            form.set('_action', 'delete');
            const response = await fetch(`/api/expenses/${expense.id}/payments/${paymentId}`, {method: 'POST', body: form});
            if (!response.ok) {
              const payload = await response.json().catch(() => null);
              throw new Error(payload?.error ?? tr('unableToDeletePaymentTryAgain'));
            }
            window.location.reload();
          } : undefined}
          submitLabel={mode === "accounting" ? tr('save') : mode === "copy" ? tr('createCopiedExpense') : mode === "payment" || mode === "payment-edit" ? tr('savePayment') : tr('saveChanges')}
          action={mode === "accounting" ? `/api/expenses/bulk?returnTo=${encodeURIComponent(returnTo)}` : mode === "copy" ? `/api/expenses?returnTo=${encodeURIComponent(returnTo)}` : `/api/expenses/${expense.id}?returnTo=${encodeURIComponent(returnTo)}`}
          categories={categories}
          banks={banks}
          paymentMethods={paymentMethods}
          suppliers={suppliers}
          employees={availableEmployees}
          initialExpense={mode === "copy" ? {...expense, attachments: []} : expense}
          accountingOnly={mode === "accounting"}
          initialMobileStep={mode === "accounting" ? 5 : mode === "payment" || mode === "payment-edit" ? 4 : mode === "attachments" ? 7 : 1}
          mobileStepOffset={mode === "copy" ? 0 : 1}
          openNewPayment={mode === "payment"}
          initialOpenPaymentId={mode === "payment-edit" ? targetPaymentId ?? undefined : undefined}
          focusAttachments={mode === "attachments"}
        />}
      </div>
    </div> : null}
  </>;
}
