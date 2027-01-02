'use client';

import {useTranslations} from 'next-intl';
import Link from 'next/link';
import {useEffect, useState} from 'react';
import {useRouter} from 'next/navigation';
import ExpenseCreationSwitcher from '@/components/ExpenseCreationSwitcher';
import {flashParamNames} from '@/lib/flash';

type Option = {
    id: number;
    code?: string;
    name: string;
    icon?: string | null;
    isFallback?: boolean | null;
    kind?: string;
    systemRole?: string | null;
    isVatSettlementDefault?: boolean
};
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
    defaultVatRate?: string | number | null
};
type InitialExpense = Parameters<typeof ExpenseCreationSwitcher>[0]['initialExpense'];
type EmployeeOption = NonNullable<Parameters<typeof ExpenseCreationSwitcher>[0]['employees']>[number];

type Props = {
    categories: Option[];
    banks: Option[];
    paymentMethods: Option[];
    suppliers: SupplierOption[];
    employees?: EmployeeOption[];
    initialExpense?: InitialExpense;
    initialOpen?: boolean;
    skipTypeStep?: boolean;
    showToolbar?: boolean;
};

export default function NewExpensePanel({
                                            categories,
                                            banks,
                                            paymentMethods,
                                            suppliers,
                                            employees = [],
                                            initialExpense,
                                            initialOpen = false,
                                            skipTypeStep = false,
                                            showToolbar = true
                                        }: Props) {
    const tr = useTranslations('records');
    const router = useRouter();
    const [isOpen, setIsOpen] = useState(initialOpen);
    const [returnAction, setReturnAction] = useState('/api/expenses');
    const [recurringAction, setRecurringAction] = useState('/api/recurring-expenses');
    const initialCreationType = initialExpense?.expenseType === 'COUNTER' ? 'counter' : initialExpense?.expenseType === 'PAYROLL' ? 'payroll'
        : initialExpense?.expenseType === 'TAX_CONTRIBUTION' ? 'tax'
        : initialExpense?.expenseType === 'VAT_SETTLEMENT' ? 'vat' : 'single';
    const [creationType, setCreationType] = useState<'counter' | 'single' | 'recurring' | 'vat' | 'tax' | 'payroll'>(initialCreationType);
    const [creationKey, setCreationKey] = useState(0);
    const [availableEmployees, setAvailableEmployees] = useState<EmployeeOption[]>(employees);

    const modalCopy = creationType === 'counter'
        ? {title: tr('newCounterExpense'), description: tr('recordAPurchaseAlreadyPaidFor')}
        : creationType === 'recurring'
        ? {title: tr('newRecurringExpense'), description: tr('setUpANewRecurringExpense')}
        : creationType === 'vat'
            ? {title: tr('newVatSettlement'), description: tr('enterANewVatPayment')}
            : creationType === 'tax'
                ? {title: tr('taxesAndContributions'), description: tr('recordTaxesAndContributionsOutsideTheScope')}
            : creationType === 'payroll'
                ? {title: tr('newSalary'), description: tr('recordEmployeePay')}
            : {title: tr('newOneOffExpense'), description: tr('enterANewOneOffExpense')};

    useEffect(() => {
        const url = new URL(window.location.href);
        url.searchParams.delete('new');
        flashParamNames.forEach(key => url.searchParams.delete(key));
        const returnTo = `${url.pathname}${url.search}`;
        setReturnAction(`/api/expenses?returnTo=${encodeURIComponent(returnTo)}`);
        setRecurringAction(`/api/recurring-expenses?returnTo=${encodeURIComponent(returnTo)}`);
    }, []);

    useEffect(() => {
        if (!isOpen || availableEmployees.length) return;
        let cancelled = false;
        fetch('/api/employees', {cache: 'no-store'})
            .then(response => response.ok ? response.json() : [])
            .then((records: EmployeeOption[]) => { if (!cancelled) setAvailableEmployees(records); })
            .catch(() => undefined);
        return () => { cancelled = true; };
    }, [isOpen, availableEmployees.length]);

    useEffect(() => {
        if (initialOpen) {
            setCreationType(initialCreationType);
            setCreationKey(value => value + 1);
            setIsOpen(true);
        }
    }, [initialOpen, initialCreationType]);

    useEffect(() => {
        const open = (event: Event) => {
            event.preventDefault();
            setCreationType(initialCreationType);
            setCreationKey(value => value + 1);
            setIsOpen(true);
        };
        window.addEventListener('tabularium:expense-new', open);
        return () => window.removeEventListener('tabularium:expense-new', open);
    }, [initialCreationType]);

    function handleSaved() {
        setIsOpen(false);
        router.refresh();
    }

    return <div className={`grid expense-new-panel${showToolbar || isOpen ? '' : ' hidden'}`}>
        {showToolbar ? <div className="toolbar-card record-toolbar-card">
            <div className="record-toolbar-card-content">
                <div className="record-toolbar-card-title">
                    <h2>{tr('expenses')}</h2>
                </div>
                <div className="record-toolbar-card-text">
                    <p className="muted">{tr('viewAndManageTaxRelatedAndNon')}</p>
                </div>
            </div>
            <div className="toolbar-actions record-toolbar-actions">
                {/*<Link className="btn btn-lg btn-default expense-import-btn-large" href="/expenses/import"><span className="btn-icon">⬆</span>Importa Excel</Link>*/}
                <Link className="btn btn-lg btn-secondary" href="/recurring-expenses">
                    <span className="btn-icon">↻</span>{tr('recurringExpenses')}
                </Link>
                <button className="btn btn-lg btn-primary" type="button" onClick={() => setIsOpen(true)}>
                    <span className="btn-icon btn-icon-add">＋</span>
                    <span className="">{tr('expense4')}</span>
                    {/*<span className="hidden-desktop">Spesa</span>*/}
                </button>
            </div>
        </div> : null}

        {isOpen ?
            <div className="modal-backdrop app-form-modal app-wizard-modal" role="dialog" aria-modal="true" aria-label={modalCopy.title} onMouseDown={() => setIsOpen(false)}>
                <div className="modal-card modal-card-wide app-wizard-modal-card" onMouseDown={(event) => event.stopPropagation()}>
                    <div className="modal-title">
                        <div>
                            <h3>{modalCopy.title}</h3>
                            <p className="muted">{modalCopy.description}</p>
                        </div>
                        <button aria-label={tr('close')} className="btn btn-neutral btn-icon-only modal-close-button" type="button" onClick={() => setIsOpen(false)}><span className="btn-icon">×</span></button>
                    </div>
                    <ExpenseCreationSwitcher key={creationKey} skipTypeStep={skipTypeStep} categories={categories} banks={banks} paymentMethods={paymentMethods}
                                             suppliers={suppliers} employees={availableEmployees} initialExpense={initialExpense} expenseAction={returnAction}
                                             recurringAction={recurringAction} onTypeChange={setCreationType}
                                             onCancel={() => setIsOpen(false)} onSaved={handleSaved}/>
                </div>
            </div> : null}
    </div>;
}
