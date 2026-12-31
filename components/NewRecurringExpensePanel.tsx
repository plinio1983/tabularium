'use client';

import {useTranslations} from 'next-intl';
import BackTrigger from '@/components/BackTrigger';
import {useEffect, useState} from 'react';
import {createPortal} from 'react-dom';
import RecurringExpenseForm from '@/components/RecurringExpenseForm';
import {flashParamNames} from '@/lib/flash';

type Option = {
    id: number;
    code?: string;
    name: string;
    icon?: string | null;
    isFallback?: boolean | null;
    kind?: string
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
    defaultExpenseCategoryId?: number | null;
    defaultVatRate?: string | number | null
};
type EmployeeOption = {
    id: number;
    firstName: string;
    lastName: string;
    employeeCode?: string | null;
    status: "ACTIVE" | "INACTIVE"
};

type Props = {
    categories: Option[];
    banks: Option[];
    paymentMethods: Option[];
    suppliers: SupplierOption[];
    employees: EmployeeOption[];
};

export default function NewRecurringExpensePanel({categories, banks, paymentMethods, suppliers, employees}: Props) {
    const tr = useTranslations('records');
    const [isOpen, setIsOpen] = useState(false);
    const [action, setAction] = useState('/api/recurring-expenses');

    useEffect(() => {
        const url = new URL(window.location.href);
        flashParamNames.forEach(key => url.searchParams.delete(key));
        const returnTo = `${url.pathname}${url.search}`;
        setAction(`/api/recurring-expenses?returnTo=${encodeURIComponent(returnTo)}`);
    }, []);

    useEffect(() => {
        const handler = (event: MouseEvent) => {
            const target = event.target as HTMLElement | null;
            if (!target?.closest('[data-recurring-expense-new]')) return;

            event.preventDefault();
            setIsOpen(true);
        };

        document.addEventListener('click', handler);
        return () => document.removeEventListener('click', handler);
    }, []);

    return <>
        <div className="toolbar-actions record-toolbar-actions">
            <BackTrigger href="/expenses">{tr('expenseList')}</BackTrigger>
            <button className="btn btn-lg btn-secondary" type="button" data-recurring-expense-new><span
                className="btn-icon btn-icon-add">＋</span>{tr('recurringExpense2')}
            </button>
        </div>

        {isOpen ? createPortal(<div className="modal-backdrop app-form-modal app-wizard-modal" role="dialog" aria-modal="true"
                       aria-label={tr('recurringExpense2')} onMouseDown={() => setIsOpen(false)}>
            <div className="modal-card modal-card-wide app-wizard-modal-card"
                 onMouseDown={(event) => event.stopPropagation()}>
                <div className="modal-title">
                    <div>
                        <h3>{tr('newRecurringExpense')}</h3>
                        <p className="muted">{tr('setUpARecurringExpenseRule')}</p>
                    </div>
                    <button aria-label={tr('close')} className="btn btn-neutral btn-icon-only modal-close-button"
                            type="button" onClick={() => setIsOpen(false)}><span className="btn-icon">×</span></button>
                </div>
                <RecurringExpenseForm
                    categories={categories}
                    banks={banks}
                    paymentMethods={paymentMethods}
                    suppliers={suppliers}
                    employees={employees}
                    action={action}
                    separateMobileTypeStep
                    onCancel={() => setIsOpen(false)}
                />
            </div>
        </div>, document.body) : null}
    </>;
}
