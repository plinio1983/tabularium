"use client";

import {useTranslations} from 'next-intl';
import {useState} from "react";
import CounterExpenseForm from "./CounterExpenseForm";
import EntryTypeStep from "./EntryTypeStep";
import ExpenseForm from "@/components/ExpenseForm";
import RecurringExpenseForm from "@/components/RecurringExpenseForm";
import MobileFormStickyActions from "@/components/MobileFormStickyActions";
import ExpenseTypeChoice, {type ExpenseCreationType} from "@/components/ExpenseTypeChoice";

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
type EmployeeOption = {
    id: number;
    firstName: string;
    lastName: string;
    employeeCode?: string | null;
    status: "ACTIVE" | "INACTIVE"
};
type InitialExpense = Parameters<typeof ExpenseForm>[0]["initialExpense"];

type CreationType = ExpenseCreationType;
type Props = {
    categories: Option[];
    banks: Option[];
    paymentMethods: Option[];
    suppliers: SupplierOption[];
    employees?: EmployeeOption[];
    expenseAction: string;
    recurringAction: string;
    initialExpense?: InitialExpense;
    initialType?: CreationType;
    skipTypeStep?: boolean;
    title?: string;
    submitLabel?: string;
    onCancel?: () => void;
    onSaved?: () => void;
    cancelHref?: string;
    onTypeChange?: (type: CreationType) => void
};

export default function ExpenseCreationSwitcher(props: Props) {
    const tr = useTranslations('records');
    const inferredType: CreationType = props.initialType
        ?? (props.initialExpense?.expenseType === "COUNTER" ? "counter" : props.initialExpense?.expenseType === "VAT_SETTLEMENT" ? "vat" : props.initialExpense?.expenseType === "TAX_CONTRIBUTION" ? "tax" : props.initialExpense?.expenseType === "PAYROLL" ? "payroll" : "single");
    const [type, setType] = useState<CreationType>(inferredType);
    const [isRecurringDefinition, setIsRecurringDefinition] = useState(props.initialType === "recurring");
    const [typeConfirmed, setTypeConfirmed] = useState(Boolean(props.skipTypeStep || props.initialExpense?.id));
    const [dateDraft, setDateDraft] = useState<Partial<Pick<NonNullable<InitialExpense>, 'receivedDate' | 'dueDate' | 'payrollPeriodStart' | 'payrollPeriodEnd'>>>({});
    const [recurringStartDate, setRecurringStartDate] = useState<string>();
    const sourceExpense = Object.keys(dateDraft).length ? {...props.initialExpense, ...dateDraft} : props.initialExpense;
    const recurringEligible = type === "single" || type === "tax" || type === "payroll";
    const totalSteps = type === "counter" ? 3 : isRecurringDefinition && recurringEligible ? 7 : type === "single" ? 7 : 6;

    function changeType(nextType: CreationType) {
        setType(nextType);
        if (nextType === "counter" || nextType === "vat" || nextType === "recurring") setIsRecurringDefinition(nextType === "recurring");
        props.onTypeChange?.(nextType);
    }

    function recurrenceControl() {
        return <div className="app-form-field full app-form-wizard-step app-form-wizard-step-1 switch-toggle-field switch-inline wide expense-recurring-definition-toggle expense-recurring-definition-toggle-internal">
            <div className="expense-recurring-definition-copy">
                <div className="switch-toggle-field-label app-form-field-label">
                    <span className="app-form-field-icon" aria-hidden="true">↻</span>
                    <span className="app-form-label">{tr('repeat')}</span>
                </div>
            </div>
            <label className="switch"><input type="checkbox" checked={isRecurringDefinition && recurringEligible} disabled={!recurringEligible} aria-label={recurringEligible ? tr('repeat') : tr('recurrenceUnavailableForThisExpenseType')} onChange={event => {
                const form = event.currentTarget.form;
                const value = (name: string) => (form?.elements.namedItem(name) as HTMLInputElement | null)?.value;
                if (isRecurringDefinition) {
                    const startDate = value('startDate');
                    if (startDate) setRecurringStartDate(startDate);
                } else {
                    const next: typeof dateDraft = {};
                    for (const name of ['receivedDate', 'dueDate', 'payrollPeriodStart', 'payrollPeriodEnd'] as const) {
                        const field = value(name);
                        if (field !== undefined) next[name] = field;
                    }
                    setDateDraft(previous => ({...previous, ...next}));
                    const startDate = value('receivedDate') || value('dueDate') || value('payrollPeriodEnd');
                    if (startDate) setRecurringStartDate(startDate);
                }
                setIsRecurringDefinition(event.currentTarget.checked);
            }}/><span className="slider"/></label>
        </div>;
    }

    const typeStep =
        <EntryTypeStep totalSteps={totalSteps} confirmed={typeConfirmed}>
            <ExpenseTypeChoice selected={type} onSelect={changeType} onSelectCounter={() => changeType("counter")} title={tr('selectExpenseType')}/>
            {!typeConfirmed ?
                <MobileFormStickyActions currentStep={1} submitStep={2} onBack={() => undefined} onNext={() => setTypeConfirmed(true)} onCancel={props.onCancel} cancelHref={props.cancelHref ?? "/expenses"} submitLabel={tr('next')}/> : null}
        </EntryTypeStep>;

    const initialExpense = type === "vat"
        ? {...sourceExpense, expenseType: "VAT_SETTLEMENT" as const}
        : type === "tax"
            ? {
                ...sourceExpense,
                expenseType: "TAX_CONTRIBUTION" as const,
                isDeclared: false,
                affectsFiscalProfit: props.initialExpense?.affectsFiscalProfit ?? true,
                vatRate: 0,
                hasElectronicInvoice: false,
                invoiceStatus: "NON_PREVISTA"
            }
            : type === "payroll"
                ? {
                    ...sourceExpense,
                    expenseType: "PAYROLL" as const,
                    isDeclared: false,
                    affectsFiscalProfit: props.initialExpense?.affectsFiscalProfit ?? true,
                    vatRate: 0,
                    hasElectronicInvoice: false,
                    invoiceStatus: "NON_PREVISTA"
                }
                : sourceExpense;

    const recurringInitialExpense = {
        ...sourceExpense,
        ...(recurringStartDate ? {startDate: recurringStartDate} : {}),
        expenseType: type === "tax" ? "TAX_CONTRIBUTION" as const : type === "payroll" ? "PAYROLL" as const : "STANDARD" as const,
    };
    const form = type === "counter"
        ? <CounterExpenseForm categories={props.categories} banks={props.banks} paymentMethods={props.paymentMethods}
            initialExpense={props.initialExpense ? {...props.initialExpense, amount: props.initialExpense.amount?.toString(), vatRate: props.initialExpense.vatRate?.toString()} : undefined} mobileStepOffset={props.skipTypeStep ? 0 : 1} hideMobileActions={!typeConfirmed}
            onBackToType={props.skipTypeStep ? undefined : () => setTypeConfirmed(false)}
            typeChoice={<ExpenseTypeChoice selected="counter" onSelect={changeType} onSelectCounter={() => changeType("counter")}/>}
            onCancel={props.onCancel} onSaved={props.onSaved} cancelHref={props.cancelHref}/>
        : isRecurringDefinition && recurringEligible
        ?
        <RecurringExpenseForm key={`recurring-${type}`} categories={props.categories} banks={props.banks} paymentMethods={props.paymentMethods} suppliers={props.suppliers} employees={props.employees} action={props.recurringAction} initialExpense={recurringInitialExpense} onCancel={props.onCancel} onSaved={props.onSaved} cancelHref={props.cancelHref} mobileStepOffset={props.skipTypeStep ? 0 : 1} onBackToType={props.skipTypeStep ? undefined : () => setTypeConfirmed(false)} hideMobileActions={!typeConfirmed} hideTypeChoice={props.skipTypeStep} recurrenceControl={recurrenceControl()}/>
        :
        <ExpenseForm key={type} categories={props.categories} banks={props.banks} paymentMethods={props.paymentMethods} suppliers={props.suppliers} employees={props.employees} action={props.expenseAction} title={props.title} submitLabel={props.submitLabel} initialExpense={initialExpense} onCancel={props.onCancel} onSaved={props.onSaved} cancelHref={props.cancelHref} onSwitchToRecurring={() => changeType("recurring")} onExpenseTypeChange={changeType} mobileStepOffset={props.skipTypeStep ? 0 : 1} onBackToType={props.skipTypeStep ? undefined : () => setTypeConfirmed(false)} hideMobileActions={!typeConfirmed} hideTypeChoice={props.skipTypeStep} recurrenceControl={recurrenceControl()}/>;

    return <>
        <div className={typeConfirmed ? "expense-creation-stage is-confirmed" : "expense-creation-stage"}>{!props.skipTypeStep && typeStep}
            <div className="expense-creation-form-stage">{form}</div>
        </div>
    </>;
}
