"use client";

import { useEffect, useState } from "react";
import {createPortal} from "react-dom";
import IncomeCreationSwitcher from '@/components/IncomeCreationSwitcher';
import { flashParamNames } from '@/lib/flash';

type Option = { id: number; name: string; icon?: string | null; isFallback?: boolean | null };
type PaymentMethodOption = Option & { kind?: string; isIncomeDefault?: boolean };
type IncomeEntityOption = { id: number; code: string; name: string; icon?: string | null };
type CustomerOption = { id: number; businessName: string; alias?: string | null; systemRole?: string | null; defaultSalesChannelId?: number | null };

export default function NewIncomePanel({ initialOpen = false, initialType = 'single', showToolbar = true, banks, paymentMethods, salesChannels, customers, initialCustomerId }: {
  initialOpen?: boolean;
  initialType?: 'single' | 'recurring';
  showToolbar?: boolean;
  banks: Option[];
  paymentMethods: PaymentMethodOption[];
  salesChannels: IncomeEntityOption[];
  customers: CustomerOption[];
  initialCustomerId?: number;
}) {
  const [isOpen, setIsOpen] = useState(initialOpen);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [creationType, setCreationType] = useState<'single' | 'recurring'>(initialType);
  const [creationKey, setCreationKey] = useState(0);
  const [returnAction, setReturnAction] = useState('/api/incomes');
  const modalCopy = creationType === 'recurring'
    ? { title: 'Nuova entrata ricorrente', description: 'Configura una nuova entrata ricorrente.' }
    : { title: 'Nuova entrata singola', description: 'Inserisci una nuova entrata singola.' };

  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete('new');
    flashParamNames.forEach(key => url.searchParams.delete(key));
    const returnTo = `${url.pathname}${url.search}`;
    setReturnAction(`/api/incomes?returnTo=${encodeURIComponent(returnTo)}`);
  }, []);

  useEffect(() => {
    const handler = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest('[data-income-new]')) return;

      event.preventDefault();
      const trigger = target.closest<HTMLElement>('[data-income-new]');
      setCreationType(trigger?.dataset.incomeNewType === 'recurring' ? 'recurring' : 'single');
      setCreationKey(value => value + 1);
      setIsOpen(true);
    };

    document.addEventListener('click', handler);
    return () => document.removeEventListener('click', handler);
  }, []);

  return (
    <div className="grid">
      {showToolbar ? <div className="toolbar-card">
        <div>
          <h2>Entrate</h2>
          <p className="muted">Gestione delle entrate fiscali e non fiscali.</p>
        </div>
        <button className="btn btn-lg btn-primary income-add-btn" type="button" data-income-new>
          <span className="btn-icon btn-icon-add">＋</span>Inserisci entrata
        </button>
      </div> : null}

      {isOpen && mounted ? createPortal(<div className="modal-backdrop app-form-modal app-wizard-modal" role="dialog" aria-modal="true" aria-label={modalCopy.title} onMouseDown={() => setIsOpen(false)}>
        <div className="modal-card modal-card-wide app-wizard-modal-card" onMouseDown={(event) => event.stopPropagation()}>
          <div className="modal-title">
            <div>
              <h3>{modalCopy.title}</h3>
              <p className="muted">{modalCopy.description}</p>
            </div>
            <button aria-label="Chiudi" className="btn btn-neutral btn-icon-only modal-close-button" type="button" onClick={() => setIsOpen(false)}><span className="btn-icon">×</span></button>
          </div>
          <IncomeCreationSwitcher key={creationKey} initialType={creationType} onTypeChange={setCreationType} initialIncome={initialCustomerId ? { customerId: initialCustomerId } : undefined} incomeAction={returnAction} recurringAction={returnAction.replace('/api/incomes', '/api/recurring-incomes')} onCancel={() => setIsOpen(false)} banks={banks} paymentMethods={paymentMethods} salesChannels={salesChannels} customers={customers} />
        </div>
      </div>, document.body) : null}
    </div>
  );
}
