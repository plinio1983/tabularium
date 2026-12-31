"use client";

import {useTranslations} from 'next-intl';
import { useEffect, useState } from "react";
import RecurringExpenseForm from "@/components/RecurringExpenseForm";

type Option = { id: number; code?: string; name: string; icon?: string | null; isFallback?: boolean | null; kind?: string };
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
  defaultExpenseCategoryId?: number | null;
  defaultVatRate?: string | number | null;
};
type EmployeeOption = { id: number; firstName: string; lastName: string; employeeCode?: string | null; status: "ACTIVE" | "INACTIVE" };

type EditRecurringExpense = {
  id: number;
  startDate?: string | Date | null;
  endDate?: string | Date | null;
  archivedAt?: string | Date | null;
  cadence?: string | null;
  dueDay?: number | null;
  dueMonth?: number | null;
  generationTiming?: string | null;
  isAutomaticPayment?: boolean | null;
  billingPeriodMode?: string | null;
  billingMonth?: number | null;
  supplierId?: number | null;
  merchant?: string | null;
  categoryId?: number | null;
  description?: string | null;
  amount?: string | number | null;
  vatRate?: string | number | null;
  isDeclared?: boolean;
  hasElectronicInvoice?: boolean;
  paymentMethodId?: number | null;
  bankId?: number | null;
  notes?: string | null;
  expenseType?: "STANDARD" | "TAX_CONTRIBUTION" | "PAYROLL";
  taxAuthorityId?: number | null;
  employeeId?: number | null;
  payrollNetAmount?: string | number | null;
  payrollExtraCompensation?: string | number | null;
  payrollGrossAmount?: string | number | null;
  payrollEmployerCost?: string | number | null;
  payrollPeriodMode?: string | null;
  payrollPeriodMonthOffset?: number | null;
  payrollPeriodStartDay?: number | null;
  payrollPeriodEndDay?: number | null;
  affectsFiscalProfit?: boolean;
};

type Props = {
  categories: Option[];
  banks: Option[];
  paymentMethods: Option[];
  suppliers: SupplierOption[];
  employees?: EmployeeOption[];
  returnTo: string;
};

export default function RecurringExpenseDetailEditModalController({ categories, banks, paymentMethods, suppliers, employees = [], returnTo }: Props) {
  const tr = useTranslations('records');
  const [expense, setExpense] = useState<EditRecurringExpense | null>(null);
  const [loadingId, setLoadingId] = useState<number | null>(null);
  const [error, setError] = useState("");

  async function openRecurringExpense(id: number) {
    setError("");
    setLoadingId(id);

    try {
      const response = await fetch(`/api/recurring-expenses/${id}/edit-data`, { cache: "no-store" });
      if (!response.ok) throw new Error(tr('unableToLoadRecurringExpense'));
      const payload = await response.json();
      setExpense(payload.expense as EditRecurringExpense);
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('errorLoadingRecurringExpense'));
    } finally {
      setLoadingId(null);
    }
  }

  useEffect(() => {
    const handler = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const trigger = target?.closest<HTMLElement>("[data-recurring-expense-detail-edit-id]");
      if (!trigger) return;

      const id = Number(trigger.dataset.recurringExpenseDetailEditId);
      if (!Number.isInteger(id) || id <= 0) return;

      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      trigger.closest("details.detail-actions-menu")?.removeAttribute("open");
      openRecurringExpense(id);
    };

    document.addEventListener("click", handler, true);
    return () => document.removeEventListener("click", handler, true);
  }, []);

  return <>
    {loadingId ? <div className="inline-modal-loading">{tr('loadingRecurringExpense')}{loadingId}…</div> : null}
    {error ? <div className="inline-modal-error">{error}</div> : null}

    {expense ? <div className="modal-backdrop app-form-modal edit-expense-client-modal app-wizard-modal" role="dialog" aria-modal="true" aria-label={tr('editRecurringExpense', {v0: expense.id})} onMouseDown={() => setExpense(null)}>
      <div className="modal-card modal-card-wide app-wizard-modal-card" onMouseDown={(event) => event.stopPropagation()}>
        <div className="modal-title">
          <div>
            <h3>{tr('editRecurringExpense2')}{expense.id}</h3>
            <p className="muted">{tr('updateTheRecurringExpenseRule')}</p>
          </div>
          <button aria-label={tr('close')} className="btn btn-neutral btn-icon-only modal-close-button" type="button" onClick={() => setExpense(null)}><span className="btn-icon">×</span></button>
        </div>
        <RecurringExpenseForm
          categories={categories}
          banks={banks}
          paymentMethods={paymentMethods}
          suppliers={suppliers}
          employees={employees}
          action={`/api/recurring-expenses/${expense.id}?returnTo=${encodeURIComponent(returnTo)}`}
          mobileStepOffset={1}
          initialExpense={expense}
          onCancel={() => setExpense(null)}
        />
      </div>
    </div> : null}
  </>;
}
