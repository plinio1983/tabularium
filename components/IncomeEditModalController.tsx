"use client";

import {copyProforma} from '@/lib/proforma';
import { useEffect, useState } from "react";
import IncomeForm from "@/components/IncomeForm";
import { clampDateToToday, clampPeriodToCurrentMonth } from "@/lib/copy-dates";

type EditIncome = {
  id: number;
  incomeType?: string;
  proforma?: unknown;
  customerId?: number | null;
  salesChannelId: number;
  description?: string | null;
  amount?: string | number | null;
  paymentMethodId?: number | null;
  creditBankId?: number | null;
  orderDate?: string | Date | null;
  dueDate?: string | Date | null;
  creditDate?: string | Date | null;
  isCredited?: boolean;
  credits?: Array<{
    id?: number;
    creditDate?: string | Date | null;
    paymentMethodId?: number | null;
    bankId?: number | null;
    amount?: string | number | null;
  }>;
  billingMonth?: number | null;
  billingYear?: number | null;
  isFiscal?: boolean;
  invoiceStatus?: string | null;
  vatRate?: string | number | null;
  notes?: string | null;
  attachments?: Array<{id: number; originalName: string; sizeBytes?: number | null; type?: "INVOICE" | "DOCUMENT" | "PAYMENT_RECEIPT" | null}>;
};

type Option = { id: number; name: string; icon?: string | null; isFallback?: boolean | null };
type PaymentMethodOption = Option & { kind?: string; isIncomeDefault?: boolean };
type IncomeEntityOption = { id: number; code: string; name: string; icon?: string | null };
type CustomerOption = { id: number; businessName: string; alias?: string | null; systemRole?: string | null; defaultSalesChannelId?: number | null };

type Props = {
  formId?: string;
  returnTo: string;
  banks: Option[];
  paymentMethods: PaymentMethodOption[];
  salesChannels: IncomeEntityOption[];
  customers: CustomerOption[];
};

export default function IncomeEditModalController({ formId, returnTo, banks, paymentMethods, salesChannels, customers }: Props) {
  const [income, setIncome] = useState<EditIncome | null>(null);
  const [mode, setMode] = useState<"accounting" | "edit" | "copy" | "credit" | "attachments">("edit");
  const [loadingId, setLoadingId] = useState<number | null>(null);
  const [error, setError] = useState("");

  async function openIncome(id: number, nextMode: "accounting" | "edit" | "copy" | "credit" | "attachments" = "edit") {
    setError("");
    setMode(nextMode);
    setLoadingId(id);

    try {
      const response = await fetch(`/api/incomes/${id}/edit-data`, { cache: "no-store" });
      if (!response.ok) throw new Error("Impossibile caricare l'entrata.");
      const payload = await response.json();
      const loadedIncome = payload.income as EditIncome;
      if (loadedIncome.incomeType === 'CASH_REGISTER' && nextMode === 'edit') {
        setIncome(null);
        document.dispatchEvent(new CustomEvent('cash-register-receipt:edit', {detail: id}));
        return;
      }
      if (loadedIncome.incomeType === 'CASH_REGISTER' && nextMode === 'copy') {
        window.location.assign(`/incomes/cash-register?${nextMode === 'copy' ? 'copyId' : 'editId'}=${id}&returnTo=${encodeURIComponent(returnTo)}`);
        return;
      }
      const creditedAmount = (loadedIncome.credits ?? []).reduce((sum, credit) => sum + Number(credit.amount ?? 0), 0);
      if (nextMode === "credit" && (loadedIncome.isCredited || creditedAmount >= Number(loadedIncome.amount ?? 0) - 0.005)) {
        setError("Questa entrata risulta già completamente accreditata.");
        return;
      }
      if (nextMode === "copy") {
        const billingPeriod = clampPeriodToCurrentMonth(loadedIncome.billingMonth, loadedIncome.billingYear);
        setIncome({
          ...loadedIncome,
          proforma: copyProforma(loadedIncome.proforma),
          orderDate: clampDateToToday(loadedIncome.orderDate ?? loadedIncome.creditDate),
          dueDate: clampDateToToday(loadedIncome.dueDate ?? loadedIncome.orderDate ?? loadedIncome.creditDate),
          creditDate: clampDateToToday(loadedIncome.creditDate),
          isCredited: false,
          credits: [],
          billingMonth: billingPeriod.month,
          billingYear: billingPeriod.year,
          attachments: [],
        });
      } else {
        setIncome(nextMode === "accounting" ? {...loadedIncome, invoiceStatus: "EMESSA"} : loadedIncome);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Errore nel caricamento dell'entrata.");
    } finally {
      setLoadingId(null);
    }
  }

  useEffect(() => {
    const handler = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const accountingTrigger = target?.closest<HTMLElement>('[data-income-accounting-id]');
      if (accountingTrigger) {
        const id = Number(accountingTrigger.dataset.incomeAccountingId);
        if (!Number.isInteger(id) || id <= 0) return;
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        void openIncome(id, 'accounting');
        return;
      }
      const editTrigger = target?.closest<HTMLElement>("[data-income-edit-id]");
      const copyTrigger = target?.closest<HTMLElement>("[data-income-copy-id]");
      const creditTrigger = target?.closest<HTMLElement>("[data-income-credit-id], [data-bulk-add-credit]");
      const attachmentsTrigger = target?.closest<HTMLElement>("[data-income-attachments-id]");
      const trigger = editTrigger ?? copyTrigger ?? creditTrigger ?? attachmentsTrigger;
      if (!trigger) return;

      const nextMode = copyTrigger ? "copy" : creditTrigger ? "credit" : attachmentsTrigger ? "attachments" : "edit";
      let id = Number(copyTrigger ? copyTrigger.dataset.incomeCopyId : creditTrigger ? creditTrigger.dataset.incomeCreditId : attachmentsTrigger ? attachmentsTrigger.dataset.incomeAttachmentsId : editTrigger?.dataset.incomeEditId);
      if (!Number.isInteger(id) || id <= 0) {
        const selected = Array.from(document.querySelectorAll<HTMLInputElement>('input[name="ids"]:checked'))
          .map(input => Number(input.value)).filter(value => Number.isInteger(value) && value > 0);
        const selectedIds = [...new Set(selected)];
        if (creditTrigger && selectedIds.length !== 1) {
          event.preventDefault();
          event.stopPropagation();
          window.alert("Seleziona una sola entrata per inserire l’accredito.");
          return;
        }
        id = selectedIds[0] ?? 0;
      }
      if (!Number.isInteger(id) || id <= 0) return;

      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      openIncome(id, nextMode);
    };

    document.addEventListener("click", handler, true);
    return () => document.removeEventListener("click", handler, true);
  }, []);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{kind: string; id: number; formId?: string}>).detail;
      if (!detail) return;
      if (detail.kind !== "incomes" || detail.formId !== formId) return;
      if (!Number.isInteger(detail.id) || detail.id <= 0) return;
      void openIncome(detail.id, "accounting");
    };
    document.addEventListener('invoice-accounting-request', handler);
    return () => document.removeEventListener('invoice-accounting-request', handler);
  }, [formId]);

  return <>
    {loadingId ? <div className="inline-modal-loading">Caricamento entrata #{loadingId}…</div> : null}
    {error ? <div className="inline-modal-error">{error}</div> : null}

    {income ? <div className="modal-backdrop app-form-modal edit-income-client-modal app-wizard-modal" role="dialog" aria-modal="true" aria-label={mode === "copy" ? `Copia entrata ${income.id}` : mode === "credit" ? `Inserisci accredito per l’entrata ${income.id}` : mode === "attachments" ? `Modifica allegati dell’entrata ${income.id}` : `Modifica entrata ${income.id}`} onMouseDown={() => setIncome(null)}>
      <div className="modal-card modal-card-wide app-wizard-modal-card" onMouseDown={(event) => event.stopPropagation()}>
        <div className="modal-title">
          <div>
            <h3>{mode === "copy" ? `Copia entrata #${income.id}` : mode === "credit" ? `Nuovo accredito · entrata #${income.id}` : mode === "attachments" ? `Modifica allegati · entrata #${income.id}` : `Modifica entrata #${income.id}`}</h3>
            <p className="muted">{mode === "copy" ? "I dati sono precompilati: puoi modificarli prima di salvare la nuova entrata." : mode === "credit" ? "Registra un nuovo accredito per questa entrata." : mode === "attachments" ? "Aggiungi, classifica o rimuovi gli allegati dell’entrata." : "Aggiorna l'entrata."}</p>
          </div>
          <button aria-label="Chiudi" className="btn btn-neutral btn-icon-only modal-close-button" type="button" onClick={() => setIncome(null)}><span className="btn-icon">×</span></button>
        </div>
        <IncomeForm
          key={`${mode}-${income.id}`}
          initialIncome={income}
          action={mode === "accounting" ? `/api/incomes/bulk?returnTo=${encodeURIComponent(returnTo)}` : mode === "copy" ? `/api/incomes?returnTo=${encodeURIComponent(returnTo)}` : `/api/incomes/${income.id}?returnTo=${encodeURIComponent(returnTo)}`}
          title={mode === "copy" ? "Nuova entrata da copia" : `Modifica entrata #${income.id}`}
          submitLabel={mode === "accounting" ? "Salva" : mode === "copy" ? "Crea entrata copiata" : mode === "credit" ? "Salva accredito" : "Salva modifiche"}
          onCancel={() => setIncome(null)}
          banks={banks}
          paymentMethods={paymentMethods}
          salesChannels={salesChannels}
          customers={customers}
          accountingOnly={mode === "accounting"}
          initialMobileStep={mode === "accounting" ? 5 : mode === "credit" ? 4 : mode === "attachments" ? 7 : 1}
          openNewCredit={mode === "credit"}
          focusAttachments={mode === "attachments"}
        />
      </div>
    </div> : null}
  </>;
}
