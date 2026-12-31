"use client";

import {useTranslations, useLocale} from 'next-intl';
import ExpenseProfitControl from '@/components/ExpenseProfitControl';
import AmountFiscalOptions from '@/components/AmountFiscalOptions';
import {InvoiceTypeSwitch} from '@/components/InvoiceControls';
import EmployeeAutocomplete from "@/components/EmployeeAutocomplete";

import Link from 'next/link';
import InfoHint from '@/components/InfoHint';
import {BillingPeriodChoices, CadenceChoices, WeekdayChoices} from '@/components/RecurringScheduleChoices';
import {weekdayLabel, weekdayFromDate} from '@/lib/recurring-cadence';
import {type FormEvent, type ReactNode, useEffect, useId, useRef, useState} from "react";
import {categoryIcon} from "@/lib/expense-ui";
import {DateField, FormField, SelectField} from "@/components/FormControls";
import {CurrencyInput} from "@/components/CurrencyInput";
import {useCompanyTimeZone} from '@/components/CompanyTimeZoneProvider';
import {dateInputInTimeZone, zonedCalendarParts} from '@/lib/company-time';
import SupplierCreateModal from "@/components/SupplierCreateModal";
import {applyCurrencyInputKeyWithState, formatCurrencyInput, resetCurrencyInput} from "@/lib/currency-input";
import MobileFormStickyActions from "@/components/MobileFormStickyActions";
import EntryTypeStep from "@/components/EntryTypeStep";
import ExpenseTypeChoice from "@/components/ExpenseTypeChoice";
import {resolveSupplierDefaultVatRate} from '@/lib/supplier-defaults';
import {formatCompactDate} from '@/lib/date-format';

type Option = {
    id: number;
    code?: string;
    name: string;
    icon?: string | null;
    isFallback?: boolean | null;
    isPrimary?: boolean;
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
    swift?: string | null;
    internalNotes?: string | null;
    defaultExpenseCategoryId?: number | null;
    defaultVatRate?: string | number | {toString(): string} | null;
};
type EmployeeOption = { id: number; firstName: string; lastName: string; employeeCode?: string | null; status: "ACTIVE" | "INACTIVE" };
type TaxAuthorityOption = { id: number; name: string; shortName?: string | null; isActive?: boolean };
type InitialRecurringExpense = {
    id?: number | null;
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
    amount?: string | number | { toString(): string } | null;
    vatRate?: string | number | { toString(): string } | null;
    isDeclared?: boolean;
    hasElectronicInvoice?: boolean;
    paymentMethodId?: number | null;
    bankId?: number | null;
    notes?: string | null;
    expenseType?: "STANDARD" | "TAX_CONTRIBUTION" | "PAYROLL";
    taxAuthorityId?: number | null;
    employeeId?: number | null;
    payrollNetAmount?: string | number | { toString(): string } | null;
    payrollExtraCompensation?: string | number | { toString(): string } | null;
    payrollGrossAmount?: string | number | { toString(): string } | null;
    payrollEmployerCost?: string | number | { toString(): string } | null;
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
    suppliers?: SupplierOption[];
    employees?: EmployeeOption[];
    action?: string;
    initialExpense?: InitialRecurringExpense;
    onCancel?: () => void;
    onSaved?: () => void;
    cancelHref?: string;
    onSwitchToSingle?: () => void;
    onSwitchToVatSettlement?: () => void;
    onSwitchToTaxContribution?: () => void;
    onSwitchToPayroll?: () => void;
    separateMobileTypeStep?: boolean;
    mobileStepOffset?: number;
    onBackToType?: () => void;
    hideMobileActions?: boolean;
    hideTypeChoice?: boolean;
    recurrenceControl?: ReactNode;
};

const cashChannel = "Cash";
const cashBankName = "Cassa";

function toDateInput(value?: string | Date | null) {
    if (!value) return "";
    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
}

function normalizeMoney(value: unknown) {
    if (value === null || value === undefined) return "";
    return String(value).replace(",", ".");
}

function isCashChannel(channel: string) {
    return channel.trim().toLowerCase() === cashChannel.toLowerCase();
}

function MoneyInput({inputRef, ...props}: React.ComponentProps<typeof CurrencyInput> & {
    inputRef?: React.RefObject<HTMLInputElement | null>
}) {
    return (
        <div className="money-input">
            <span>€</span>
            <CurrencyInput ref={inputRef} clearable {...props} />
        </div>
    );
}

function SupplierAutocomplete({
                                  suppliers = [],
                                  initialSupplierId,
                                  initialMerchant,
                                  onValueChange,
                                  onSupplierSelected,
                                  categories = [],
                              }: {
    suppliers?: SupplierOption[];
    initialSupplierId?: number | null;
    initialMerchant?: string | null;
    onValueChange?: (value: string) => void;
    onSupplierSelected?: (supplier: SupplierOption) => void;
    categories?: Option[];
}) {
    const tr = useTranslations('records');
    const initial = suppliers.find((supplier) => supplier.id === initialSupplierId) ?? null;
    const [query, setQuery] = useState(initial?.businessName ?? initialMerchant ?? "");
    const [selected, setSelected] = useState<SupplierOption | null>(initial);
    const [results, setResults] = useState<SupplierOption[]>(suppliers.slice(0, 10));
    const [isOpen, setIsOpen] = useState(false);
    const [activeIndex, setActiveIndex] = useState(0);
    const [showCreate, setShowCreate] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handler = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) setIsOpen(false);
        };
        document.addEventListener("mousedown", handler);
        return () => document.removeEventListener("mousedown", handler);
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        const timer = window.setTimeout(async () => {
            const params = query.trim() ? `?search=${encodeURIComponent(query.trim())}` : "";
            const response = await fetch(`/api/suppliers${params}`, {signal: controller.signal}).catch(() => null);
            if (!response?.ok) return;
            const data = await response.json();
            setResults(Array.isArray(data) ? data : []);
            setActiveIndex(0);
        }, 180);

        return () => {
            controller.abort();
            window.clearTimeout(timer);
        };
    }, [query]);

    function selectSupplier(supplier: SupplierOption) {
        setSelected(supplier);
        setQuery(supplier.businessName);
        onValueChange?.(supplier.businessName);
        onSupplierSelected?.(supplier);
        setIsOpen(false);
    }

    function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
        if (!isOpen && ["ArrowDown", "ArrowUp"].includes(event.key)) setIsOpen(true);
        if (event.key === "ArrowDown") {
            event.preventDefault();
            setActiveIndex((index) => Math.min(index + 1, results.length - 1));
        }
        if (event.key === "ArrowUp") {
            event.preventDefault();
            setActiveIndex((index) => Math.max(index - 1, 0));
        }
        if (event.key === "Enter" && isOpen && results[activeIndex]) {
            event.preventDefault();
            selectSupplier(results[activeIndex]);
        }
        if (event.key === "Escape") setIsOpen(false);
    }

    return (
        <div className="entity-autocomplete entity-autocomplete-wide" ref={containerRef}>
            <input type="hidden" name="supplierId" value={selected?.id ?? ""}/>
            <input type="hidden" name="merchant" value={selected?.businessName ?? query}/>
            <div className="entity-autocomplete-heading">
                <label className="app-form-field-label entity-autocomplete-label" htmlFor="recurring-expense-supplier-search">
                    <span className="app-form-field-icon" aria-hidden="true">◎</span>
                    <span>{tr('merchantSupplier')}</span>
                </label>
                <button
                    type="button"
                    className="btn btn-lg btn-link entity-autocomplete-create"
                    onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        setShowCreate(true);
                    }}
                >
                    <span className="btn-icon btn-icon-add">＋</span> {tr('new')}
                </button>
            </div>
            <div className="entity-autocomplete-input-row">
                    <input
                        id="recurring-expense-supplier-search"
                        value={query}
                        onChange={(event) => {
                            setQuery(event.target.value);
                            onValueChange?.(event.target.value);
                            setSelected(null);
                            setIsOpen(true);
                        }}
                        onFocus={() => setIsOpen(true)}
                        onKeyDown={onKeyDown}
                        placeholder={tr('businessNameOrContact')}
                        autoComplete="off"
                        required
                    />
            </div>

            {isOpen && (
                <div className="entity-autocomplete-results" role="listbox">
                    {results.length ? (
                        results.map((supplier, index) => (
                            <button
                                type="button"
                                key={supplier.id}
                                className={index === activeIndex ? "active" : ""}
                                onMouseEnter={() => setActiveIndex(index)}
                                onMouseDown={(event) => {
                                    event.preventDefault();
                                    selectSupplier(supplier);
                                }}
                            >
                                <strong>{supplier.businessName}</strong>
                                {supplier.alias && <small>{tr('contact')} {supplier.alias}</small>}
                            </button>
                        ))
                    ) : (
                        <div className="entity-autocomplete-empty">{tr('noMerchantOrSupplierFound')}</div>
                    )}
                </div>
            )}

            <SupplierCreateModal
                open={showCreate}
                onClose={() => setShowCreate(false)}
                categories={categories}
                initialBusinessName={query}
                context="nested"
                onCreated={(supplier) => {
                    setResults((current) => [
                        supplier,
                        ...current.filter((item) => item.id !== supplier.id),
                    ]);
                    selectSupplier(supplier);
                }}
            />
        </div>
    );
}

function ProductServiceAutocomplete({initialValue = "", onValueChange}: {
    initialValue?: string | null;
    onValueChange?: (value: string) => void
}) {
    const tr = useTranslations('records');
    const [query, setQuery] = useState(initialValue ?? "");
    const [results, setResults] = useState<string[]>([]);
    const [isOpen, setIsOpen] = useState(false);
    const [activeIndex, setActiveIndex] = useState(0);
    const containerRef = useRef<HTMLDivElement>(null);
    const inputId = useId();

    useEffect(() => {
        const handler = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) setIsOpen(false);
        };
        document.addEventListener("mousedown", handler);
        return () => document.removeEventListener("mousedown", handler);
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        const timer = window.setTimeout(async () => {
            const params = query.trim() ? `?search=${encodeURIComponent(query.trim())}` : "";
            const response = await fetch(`/api/expense-descriptions${params}`, {signal: controller.signal}).catch(() => null);
            if (!response?.ok) return;
            const data = await response.json();
            setResults(Array.isArray(data) ? data : []);
            setActiveIndex(0);
        }, 180);

        return () => {
            controller.abort();
            window.clearTimeout(timer);
        };
    }, [query]);

    function selectSuggestion(value: string) {
        setQuery(value);
        onValueChange?.(value);
        setIsOpen(false);
    }

    function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
        if (!isOpen && ["ArrowDown", "ArrowUp"].includes(event.key)) setIsOpen(true);
        if (event.key === "ArrowDown") {
            event.preventDefault();
            setActiveIndex((index) => Math.min(index + 1, results.length - 1));
        }
        if (event.key === "ArrowUp") {
            event.preventDefault();
            setActiveIndex((index) => Math.max(index - 1, 0));
        }
        if (event.key === "Enter" && isOpen && results[activeIndex]) {
            event.preventDefault();
            selectSuggestion(results[activeIndex]);
        }
        if (event.key === "Escape") setIsOpen(false);
    }

    return (
        <div className="app-form-field full product-suggestion-picker" ref={containerRef}>
            <label className="app-form-field-label" htmlFor={inputId}>
                <span className="app-form-field-icon" aria-hidden="true">≡</span>
                <span>{tr('productService')}</span>
            </label>
            <input
                id={inputId}
                name="description"
                required
                placeholder={tr('expenseDescription2')}
                value={query}
                onChange={(event) => {
                    setQuery(event.target.value);
                    onValueChange?.(event.target.value);
                    setIsOpen(true);
                }}
                onFocus={() => setIsOpen(true)}
                onKeyDown={onKeyDown}
                autoComplete="off"
            />
            {isOpen && results.length > 0 && (
                <div className="suggestion-results" role="listbox">
                    {results.map((value, index) => (
                        <button
                            type="button"
                            key={`${value}-${index}`}
                            className={index === activeIndex ? "active" : ""}
                            onMouseEnter={() => setActiveIndex(index)}
                            onMouseDown={(event) => {
                                event.preventDefault();
                                selectSuggestion(value);
                            }}
                        >
                            {value}
                        </button>
                    ))}
                </div>
            )}

        </div>
    );
}

export default function RecurringExpenseForm({
                                                 categories,
                                                 banks,
                                                 paymentMethods,
                                                 suppliers = [],
                                                 action = "/api/recurring-expenses",
                                                 initialExpense,
                                                 onCancel,
                                                 onSaved,
                                                 cancelHref,
                                                 onSwitchToSingle,
                                                 onSwitchToVatSettlement,
                                                 onSwitchToTaxContribution,
                                                 onSwitchToPayroll,
                                                 separateMobileTypeStep = false,
                                                 mobileStepOffset = 0,
                                                 onBackToType,
                                                 hideMobileActions = false,
                                                 hideTypeChoice = false,
                                                 employees = [],
                                                 recurrenceControl,
                                             }: Props) {
    const tr = useTranslations('records');
    const locale = useLocale();
    const monthOptions = [
        [1, tr('january')],
        [2, tr('february')],
        [3, tr('march')],
        [4, tr('april')],
        [5, tr('may')],
        [6, tr('june')],
        [7, tr('july')],
        [8, tr('august')],
        [9, tr('september')],
        [10, tr('october')],
        [11, tr('november')],
        [12, tr('december')],
    ] as const;
    const generationTimingOptions = [
        {value: "FIRST_OF_MONTH", label: tr('firstOfTheMonth')},
        {value: "DAYS_7_BEFORE", label: tr('label7DaysBeforeDueDate')},
        {value: "DAYS_10_BEFORE", label: tr('label10DaysBeforeDueDate')},
        {value: "DAYS_15_BEFORE", label: tr('label15DaysBeforeDueDate')},
        {value: "DAYS_30_BEFORE", label: tr('label30DaysBeforeDueDate')},
        {value: "ON_DUE_DATE", label: tr('onTheDueDate')},
    ] as const;
    const isExistingExpense = Boolean(initialExpense?.id);
    const timeZone = useCompanyTimeZone();
    const today = dateInputInTimeZone(timeZone);
    const currentMonth = zonedCalendarParts(new Date(), timeZone)?.month ?? 1;
    const initialPaymentMethodId = initialExpense?.paymentMethodId && paymentMethods.some(method => method.id === initialExpense.paymentMethodId)
        ? String(initialExpense.paymentMethodId)
        : "";
    const cashBankIdValue = banks.find(bank => bank.name.trim().toLowerCase() === cashBankName.toLowerCase())?.id.toString()
        ?? banks.find(bank => bank.isFallback)?.id.toString()
        ?? "";
    const initialSelectedPaymentMethodName = paymentMethods.find(method => String(method.id) === initialPaymentMethodId)?.name ?? "";
    const initialBankId = isCashChannel(initialSelectedPaymentMethodName) && cashBankIdValue
        ? cashBankIdValue
        : initialExpense?.bankId?.toString() ?? banks.find(bank => bank.isPrimary)?.id.toString() ?? "";
    const [cadence, setCadence] = useState(initialExpense?.cadence ?? "MONTHLY");
    const [expenseType, setExpenseType] = useState<"STANDARD" | "TAX_CONTRIBUTION" | "PAYROLL">(initialExpense?.expenseType ?? "STANDARD");
    const isTaxContribution = expenseType === "TAX_CONTRIBUTION";
    const isPayroll = expenseType === "PAYROLL";
    const [taxAuthorities, setTaxAuthorities] = useState<TaxAuthorityOption[]>([]);
    const [taxAuthorityId, setTaxAuthorityId] = useState(String(initialExpense?.taxAuthorityId ?? ""));
    const [employeeId, setEmployeeId] = useState(String(initialExpense?.employeeId ?? ""));
    const [payrollNetAmount, setPayrollNetAmount] = useState(normalizeMoney(initialExpense?.payrollNetAmount ?? initialExpense?.amount).replace(".", ","));
    const [payrollExtraCompensation, setPayrollExtraCompensation] = useState(normalizeMoney(initialExpense?.payrollExtraCompensation).replace(".", ","));
    const [payrollGrossAmount, setPayrollGrossAmount] = useState(normalizeMoney(initialExpense?.payrollGrossAmount).replace(".", ","));
    const [payrollEmployerCost, setPayrollEmployerCost] = useState(normalizeMoney(initialExpense?.payrollEmployerCost).replace(".", ","));
    const [payrollPeriodMode, setPayrollPeriodMode] = useState(initialExpense?.payrollPeriodMode ?? "FULL_MONTH");
    const [payrollPeriodMonthOffset, setPayrollPeriodMonthOffset] = useState(String(initialExpense?.payrollPeriodMonthOffset ?? -1));
    const [payrollPeriodStartDay, setPayrollPeriodStartDay] = useState(String(initialExpense?.payrollPeriodStartDay ?? 1));
    const [payrollPeriodEndDay, setPayrollPeriodEndDay] = useState(String(initialExpense?.payrollPeriodEndDay ?? 31));
    const [affectsFiscalProfit, setAffectsFiscalProfit] = useState(initialExpense?.affectsFiscalProfit ?? (isTaxContribution || isPayroll));
    const [billingPeriodMode, setBillingPeriodMode] = useState(initialExpense?.billingPeriodMode ?? "SAME_MONTH");
    const [billingMonth, setBillingMonth] = useState(String(initialExpense?.billingMonth ?? currentMonth));
    const [isDeclared, setIsDeclared] = useState(initialExpense?.isDeclared ?? true);
    const [hasElectronicInvoice, setHasElectronicInvoice] = useState(initialExpense?.hasElectronicInvoice ?? true);
    const [isAutomaticAccrual, setIsAutomaticAccrual] = useState(Boolean(initialExpense?.isAutomaticPayment));
    const [paymentMethodId, setPaymentMethodId] = useState(initialPaymentMethodId);
    const [bankId, setBankId] = useState(initialBankId);
    const [submitError, setSubmitError] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [mobileStep, setMobileStep] = useState(1);
    const [typeConfirmed, setTypeConfirmed] = useState(false);
    const choosingType = separateMobileTypeStep && !typeConfirmed;
    const skipAccounting = separateMobileTypeStep && (isPayroll || isTaxContribution);
    const stepOffset = separateMobileTypeStep ? 1 : mobileStepOffset;
    const stepNumber = mobileStep + stepOffset - (skipAccounting && mobileStep > 4 ? 1 : 0);
    const totalSteps = 6 + stepOffset - (skipAccounting ? 1 : 0);
    const initialSupplier = suppliers.find(supplier => supplier.id === initialExpense?.supplierId);
    const fallbackCategoryId = categories.find(category => category.code === "DEFAULT")?.id;
    const [amount, setAmount] = useState(normalizeMoney(initialExpense?.amount).replace(".", ","));
    const [vatRate, setVatRate] = useState(
        initialExpense?.vatRate != null
            ? normalizeMoney(initialExpense.vatRate)
            : initialSupplier?.defaultVatRate != null
                ? normalizeMoney(initialSupplier.defaultVatRate)
                : "22",
    );
    const [startDate, setStartDate] = useState(toDateInput(initialExpense?.startDate) || today);
    const [hasEndDate, setHasEndDate] = useState(Boolean(initialExpense?.endDate));
    const [endDate, setEndDate] = useState(toDateInput(initialExpense?.endDate));
    const [dueDay, setDueDay] = useState(String(Math.min(30, initialExpense?.dueDay ?? 1)));
    const [dueMonth, setDueMonth] = useState(String(initialExpense?.dueMonth ?? currentMonth));
    const [generationTiming, setGenerationTiming] = useState(initialExpense?.generationTiming ?? "FIRST_OF_MONTH");
    const [categoryId, setCategoryId] = useState(String(
        initialExpense?.categoryId
        ?? initialSupplier?.defaultExpenseCategoryId
        ?? fallbackCategoryId
        ?? ""
    ));
    const [supplierName, setSupplierName] = useState(
        suppliers.find(supplier => supplier.id === initialExpense?.supplierId)?.businessName ?? initialExpense?.merchant ?? "",
    );
    const [description, setDescription] = useState(initialExpense?.description ?? (initialExpense?.expenseType === "PAYROLL" ? tr('accrualPeriod') : ""));
    const [notes, setNotes] = useState(initialExpense?.notes ?? "");
    const formRef = useRef<HTMLFormElement>(null);
    const amountRef = useRef<HTMLInputElement>(null);
    const amountKeyStateRef = useRef<{ separatorDigits: 0 | 1 | null }>({separatorDigits: null});
    const vatRateTouchedRef = useRef(false);
    const selectedPaymentMethodName = paymentMethods.find(method => String(method.id) === paymentMethodId)?.name ?? "";
    const cashBankLocked = isAutomaticAccrual && isCashChannel(selectedPaymentMethodName) && Boolean(cashBankIdValue);
    const isYearly = cadence === "YEARLY" || cadence === "EVERY_2_YEARS";
    const normalizedPayrollNet = payrollNetAmount.replace(",", ".");
    const normalizedPayrollExtra = payrollExtraCompensation.replace(",", ".");
    const normalizedAmount = isPayroll ? (Number(normalizedPayrollNet || 0) + Number(normalizedPayrollExtra || 0)).toFixed(2) : amount.replace(",", ".");
    const amountValue = Number(normalizedAmount || 0);
    const activeVatRate = isDeclared ? Number(vatRate || 0) : 0;
    const netAmount = activeVatRate > 0 ? amountValue / (1 + activeVatRate / 100) : amountValue;

    useEffect(() => {
        if (!isTaxContribution) return;
        fetch('/api/tax-authorities', {cache: 'no-store'})
            .then(response => response.ok ? response.json() : [])
            .then((records: TaxAuthorityOption[]) => setTaxAuthorities(records))
            .catch(() => setTaxAuthorities([]));
    }, [isTaxContribution]);

    useEffect(() => {
        if (!isTaxContribution && !isPayroll) return;
        setIsDeclared(false);
        setHasElectronicInvoice(false);
        setVatRate("0");
        setBillingPeriodMode("SAME_MONTH");
        if (isPayroll && !description.trim()) setDescription(tr('accrualPeriod'));
    }, [description, isPayroll, isTaxContribution]);

    useEffect(() => {
        if (!isDeclared) {
            setBillingPeriodMode("SAME_MONTH");
            setHasElectronicInvoice(false);
            setVatRate("0");
        }
    }, [isDeclared]);

    function updateDeclared(checked: boolean) {
        setIsDeclared(checked);
        if (!checked) {
            setHasElectronicInvoice(false);
            setVatRate("0");
        } else if (vatRate === "0") {
            setVatRate("22");
        }
    }

    function handleAmountChange(value: string) {
        setAmount(formatCurrencyInput(value));
        amountRef.current?.setCustomValidity("");
    }

    function appendAmountKey(key: string) {
        const update = (current: string) => applyCurrencyInputKeyWithState(current, key, amountKeyStateRef.current);
        if (isPayroll) setPayrollNetAmount(update);
        else setAmount(update);
        amountRef.current?.setCustomValidity("");
        focusAmount();
    }

    function focusAmount() {
        window.requestAnimationFrame(() => amountRef.current?.focus({preventScroll: true}));
    }

    useEffect(() => {
        if (mobileStep === 2 && window.matchMedia("(max-width: 900px)").matches) focusAmount();
    }, [mobileStep]);

    function validateMobileStep() {
        if (mobileStep === 2 && (!Number.isFinite(amountValue) || amountValue <= 0)) {
            amountRef.current?.setCustomValidity(tr('enterAnAmountGreaterThanZero'));
            amountRef.current?.reportValidity();
            amountRef.current?.focus();
            return false;
        }
        const elements = Array.from(formRef.current?.querySelectorAll<HTMLElement>(`.app-form-wizard-step-${mobileStep}`) ?? []);
        const fields = elements.flatMap(element =>
            Array.from(element.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea")),
        );
        const invalid = fields.find(field => !field.disabled && !field.checkValidity());
        if (!invalid) return true;
        invalid.reportValidity();
        invalid.focus();
        return false;
    }

    function goToMobileStep(step: number) {
        if (skipAccounting && step === 4) step = mobileStep < 4 ? 5 : 3;
        setMobileStep(Math.max(1, Math.min(6, step)));
        window.requestAnimationFrame(() => {
            const scrollContainer = formRef.current?.closest<HTMLElement>(".modal-card");
            if (scrollContainer) scrollContainer.scrollTo({top: 0, behavior: "auto"});
            window.scrollTo({top: 0, behavior: "auto"});
        });
    }

    function nextMobileStep() {
        if (validateMobileStep()) goToMobileStep(mobileStep + 1);
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        if (window.matchMedia("(max-width: 900px)").matches && mobileStep < 6) {
            event.preventDefault();
            nextMobileStep();
            return;
        }
        if (!onSaved) return;
        event.preventDefault();
        setSubmitError("");
        setIsSubmitting(true);

        try {
            const response = await fetch(action, {
                method: "POST",
                body: new FormData(event.currentTarget),
                headers: {
                    Accept: "application/json",
                    "X-Requested-With": "fetch",
                },
            });
            if (!response.ok) {
                let message = tr('unableToSaveRecurringExpense');
                try {
                    const payload = await response.json();
                    message = payload?.code === 'supplier_not_found' ? tr('supplierNotFoundUseNewInThe2') : payload?.error || message;
                } catch {
                    // Non-JSON responses keep the generic message.
                }
                throw new Error(message);
            }
            onSaved();
        } catch (error) {
            setSubmitError(error instanceof Error ? error.message : tr('unableToSaveRecurringExpense'));
        } finally {
            setIsSubmitting(false);
        }
    }

    const employee = isPayroll ? employees.find(item => String(item.id) === employeeId) : undefined;
    const authority = isTaxContribution ? taxAuthorities.find(item => String(item.id) === taxAuthorityId) : undefined;
    const notesId = useId();

    const typeChoice = (mobile: boolean) => <ExpenseTypeChoice
            recurringOnly={separateMobileTypeStep}
            availableTypes={isExistingExpense ? undefined : ["single", "tax", "payroll"]}
            showCounter={isExistingExpense}
            selected={isTaxContribution ? "tax" : isPayroll ? "payroll" : "single"}
            className={mobile ? "" : "app-form-wizard-step app-form-wizard-step-1"}
            disabled={isExistingExpense}
            onSelect={type => {
                if (type === "tax" || type === "payroll") setAffectsFiscalProfit(true);
                if (type === "single") setExpenseType("STANDARD");
                if (type === "tax") setExpenseType("TAX_CONTRIBUTION");
                if (type === "payroll") setExpenseType("PAYROLL");
            }}
            disabledTypes={[
                "vat",
                "recurring",
            ]}
            onSelectCounter={undefined}
        />;

    const form = (
        <form ref={formRef} className={`form app-record-form recurring-record-form recurring-expense-form app-form-wizard recurring-form-wizard app-form-wizard-current-${mobileStep} ${stepOffset ? "expense-type-step-external" : ""}`} action={action} method="post" onSubmit={handleSubmit} data-in-place-submit={onSaved ? "true" : undefined}>
            <div className="app-form-wizard-header full">
                <div className="app-form-wizard-heading">
                    <span>{tr('step')} {stepNumber} {tr('of')} {totalSteps}</span>
                    <strong>
                        <span>{[tr('recurrence'), tr('amount'), tr('details'), tr('accounting'), tr('payment'), tr('notes')][mobileStep - 1]}</span>
                    </strong>
                </div>
                <InfoHint compactOnly title={tr('stepInformation')}>{[tr('startDateFrequencyAndScheduledDayWeekly'), tr('amountTaxTreatmentAndVatRate'), tr('expenseDetailsCategoryAndDescription'), tr('invoicingAndAccountingPeriod'), tr('automationPaymentMethodAndBank'), tr('internalNotesAndReview')][mobileStep - 1]}</InfoHint>
                <div className="app-form-wizard-progress" aria-label={tr('stepOf', {v0: stepNumber, v1: totalSteps})}>
                    <span style={{width: `${stepNumber / totalSteps * 100}%`}}/>
                </div>
            </div>

            <input type="hidden" name="expenseType" value={expenseType}/>
            {!hideTypeChoice && typeChoice(false)}
            {recurrenceControl ? <div className="full hidden-md-down">{recurrenceControl}</div> : null}

            <details className="form-section full recurring-form-section recurring-document-section recurring-dates-section" open>
                <summary>
                    <span className="info-label-row"><span>{tr('recurrenceAndDueDate')}</span><InfoHint compactOnly title={tr('recurrenceAndDueDate')}>{tr('startDateFrequencyAndScheduledDay')}</InfoHint></span><small className="info-hint-desktop-text">{tr('startDateFrequencyAndScheduledDay')}</small>
                </summary>
                <div className="form-section-grid recurring-form-section-grid">
                    <DateField className="app-form-wizard-step app-form-wizard-step-1" label={tr('startDate')} name="startDate" value={startDate} onChange={setStartDate} required/>
                    {recurrenceControl ? <div className="full hidden-md-up app-form-wizard-step app-form-wizard-step-1">{recurrenceControl}</div> : null}

                    <CadenceChoices
                        className="app-form-wizard-step app-form-wizard-step-1"
                        label={tr('frequency')} hint={cadence === 'WEEKLY' ? tr('theFirstEntryFallsOnTheChosen') : undefined}
                        value={cadence}
                        onChange={next => {
                            if ((next === 'WEEKLY') !== (cadence === 'WEEKLY')) setDueDay(String(next === 'WEEKLY' ? weekdayFromDate(startDate || today) : 1));
                            if (next === 'WEEKLY' && cadence !== 'WEEKLY') setGenerationTiming('ON_DUE_DATE');
                            setCadence(next);
                        }}
                    />

                    {cadence === 'WEEKLY' ? <WeekdayChoices className="app-form-wizard-step app-form-wizard-step-1"
                        name="dueDay" value={dueDay} onChange={setDueDay}/> : isYearly ? (
                        <>
                            <SelectField className="app-form-wizard-step app-form-wizard-step-1" label={tr('dueDay')} icon="№" name="dueDay" value={dueDay} onChange={setDueDay} required options={Array.from({length: 30}, (_, index) => ({
                                value: index + 1,
                                label: String(index + 1)
                            }))}/>
                            <SelectField className="app-form-wizard-step app-form-wizard-step-1" label={tr('dueMonth')} icon="▦" name="dueMonth" value={dueMonth} onChange={setDueMonth} required options={monthOptions.map(([value, label]) => ({
                                value,
                                label
                            }))}/>
                        </>
                    ) : (
                        <SelectField className="app-form-wizard-step app-form-wizard-step-1" label={tr('dayOfMonth')} icon="№" name="dueDay" value={dueDay} onChange={setDueDay} required options={Array.from({length: 30}, (_, index) => ({
                            value: index + 1,
                            label: String(index + 1)
                        }))}/>
                    )}
                    <SelectField
                        className="app-form-wizard-step app-form-wizard-step-1"
                        label={tr('generateExpense')}
                        icon="◷"
                        name="generationTiming"
                        value={generationTiming}
                        onChange={setGenerationTiming}
                        required
                        options={[...generationTimingOptions]}
                    />
                    <div className="app-form-field app-form-wizard-step app-form-wizard-step-1 switch-toggle-field switch-inline wide">
                        <div className="switch-toggle-field-label app-form-field-label">
                            <span className="app-form-field-icon" aria-hidden="true">◷</span><span className="app-form-label">{tr('setEndDate')}</span>
                        </div>
                        <label className="switch"><input type="checkbox" checked={hasEndDate} onChange={event => setHasEndDate(event.currentTarget.checked)}/><span className="slider"/></label>
                    </div>
                    {hasEndDate ?
                        <DateField className="app-form-wizard-step app-form-wizard-step-1" label={tr('endDate')} name="endDate" value={endDate} onChange={setEndDate} min={startDate} required/> : null}
                </div>
            </details>

            <details className="form-section full recurring-form-section recurring-document-section recurring-details-section app-form-wizard-step app-form-wizard-step-3" open>
                <summary>
                    <span className="info-label-row"><span>{isPayroll ? tr('employeeAndWorkPeriod') : isTaxContribution ? tr('authorityAndDetails') : tr('supplierAndDetails')}</span><InfoHint compactOnly title={tr('expenseDetails')}>{tr('expenseDetailsCategoryAndDescription2')}</InfoHint></span><small className="info-hint-desktop-text">{tr('expenseDetailsCategoryAndDescription2')}</small>
                </summary>
                <div className="form-section-grid recurring-form-section-grid">
                    {!isTaxContribution && !isPayroll ? <SupplierAutocomplete suppliers={suppliers} initialSupplierId={initialExpense?.supplierId ?? null} initialMerchant={initialExpense?.merchant ?? ""} onValueChange={setSupplierName} categories={categories} onSupplierSelected={supplier => {
                        if (supplier.defaultExpenseCategoryId && categories.some(category => category.id === supplier.defaultExpenseCategoryId)) {
                            setCategoryId(String(supplier.defaultExpenseCategoryId));
                        }
                        if (!vatRateTouchedRef.current && isDeclared && supplier.defaultVatRate != null) {
                            setVatRate(current => resolveSupplierDefaultVatRate({
                                currentVatRate: current,
                                supplierDefaultVatRate: supplier.defaultVatRate,
                                vatRateTouched: vatRateTouchedRef.current,
                                isFiscal: isDeclared,
                            }));
                        }
                    }}/> : null}

                    {isTaxContribution ? <SelectField label={tr('taxAuthority')} icon="⌂" name="taxAuthorityId" required value={taxAuthorityId} onChange={setTaxAuthorityId} options={[
                        {value: "", label: tr('selectTaxAuthority'), disabled: true},
                        ...taxAuthorities.filter(item => item.isActive !== false || String(item.id) === taxAuthorityId).map(item => ({value: item.id, label: item.shortName ? `${item.shortName} · ${item.name}` : item.name}))
                    ]}/> : null}

                    {isPayroll ? <EmployeeAutocomplete employees={employees} value={employeeId} onChange={setEmployeeId}/> : null}

                    <SelectField label={tr('category')} icon="◇" name="categoryId" required value={categoryId} onChange={setCategoryId} options={[
                        {value: "", label: tr('selectCategory'), disabled: true},
                        ...categories.map(category => ({
                            value: category.id,
                            label: category.icon ? `${categoryIcon(category)} ${category.name}` : category.name
                        }))
                    ]}/>

                    <ProductServiceAutocomplete initialValue={initialExpense?.description ?? (isPayroll ? tr('accrualPeriod') : "")} onValueChange={setDescription}/>

                    {isPayroll ? <>
                        <SelectField label={tr('accrualMonth')} icon="▦" name="payrollPeriodMonthOffset" value={payrollPeriodMonthOffset} onChange={setPayrollPeriodMonthOffset} options={[
                            {value: -1, label: tr('previousMonth')},
                            {value: 0, label: tr('sameAccountingMonth')},
                            {value: 1, label: tr('nextMonth')},
                        ]}/>
                        <SelectField label={tr('accrualDuration')} icon="↔" name="payrollPeriodMode" value={payrollPeriodMode} onChange={setPayrollPeriodMode} options={[
                            {value: "FULL_MONTH", label: tr('fullMonth')},
                            {value: "DAY_RANGE", label: tr('dayRange')},
                        ]}/>
                        {payrollPeriodMode === "DAY_RANGE" ? <>
                            <FormField label={tr('fromDay')} icon="№"><input type="number" name="payrollPeriodStartDay" min="1" max="31" required value={payrollPeriodStartDay} onChange={event => setPayrollPeriodStartDay(event.currentTarget.value)}/></FormField>
                            <FormField label={tr('toDay')} icon="№"><input type="number" name="payrollPeriodEndDay" min="1" max="31" required value={payrollPeriodEndDay} onChange={event => setPayrollPeriodEndDay(event.currentTarget.value)}/></FormField>
                        </> : null}
                    </> : null}
                </div>
            </details>

            <details className="form-section full recurring-form-section recurring-document-section recurring-amount-section" open>
                <summary>
                    <span>{isPayroll ? tr('salaryAmounts') : isTaxContribution ? tr('taxAmount') : tr('amountAndVat')}</span>
                    <small>{isPayroll ? tr('netPayExtraPayAndEmployerCost') : tr('taxTreatmentAndExpenseAmount')}</small>
                </summary>
                <div className="form-section-grid recurring-form-section-grid">
                    <div className={`amount-vat-row app-form-wizard-step app-form-wizard-step-2 recurring-wizard-amount${!isTaxContribution && !isPayroll ? " amount-fiscal-layout" : ""}`}>
                        <div className={`recurring-wizard-amount-entry full${!isTaxContribution && !isPayroll ? " amount-fiscal-entry" : ""}`}>
                            {!isTaxContribution && !isPayroll && <input type="hidden" name="isDeclared" value={String(isDeclared)}/>}
                            <div className={`recurring-amount-control flex-grow${!isTaxContribution && !isPayroll ? " amount-fiscal-control" : ""}`}>
                                <label className="recurring-wizard-amount-field">
                                    <div className="app-form-field-label switch-toggle-field-label">
                                        <span className="app-form-field-icon">€</span>
                                        <span>{isPayroll ? tr('netPayOnPayslip') : isTaxContribution ? tr('paymentAmount') : tr('costIncludingVat')}</span>

                                    </div>
                                    <div className="amount-input-row">
                                    <MoneyInput inputRef={amountRef} value={isPayroll ? payrollNetAmount : amount} onValueChange={isPayroll ? value => setPayrollNetAmount(formatCurrencyInput(value)) : handleAmountChange}
                                                onClear={() => resetCurrencyInput(amountKeyStateRef.current)} required suppressSoftKeyboard/>
                                        {!isPayroll && !isTaxContribution ? <div className="recurring-expense-amount-vat-excluded amount-input-net" aria-live="polite">
                                            <div className="text-muted net-label hidden-sm-down">{tr('net')}</div>
                                            <strong>€ {netAmount.toLocaleString(locale, {
                                                minimumFractionDigits: 2,
                                                maximumFractionDigits: 2,
                                            })}</strong>
                                        </div> : null}
                                    </div>
                                    <input type="hidden" name="amount" value={normalizedAmount}/>
                                    {isPayroll ? <input type="hidden" name="payrollNetAmount" value={normalizedPayrollNet}/> : null}
                                </label>
                                {!isTaxContribution && !isPayroll && <AmountFiscalOptions disabled={isSubmitting} fiscal={isDeclared} vatRate={vatRate} onFiscalChange={value => {updateDeclared(value); focusAmount();}} onVatChange={value => {vatRateTouchedRef.current = true; setVatRate(value); focusAmount();}}/>}
                            </div>
                        </div>
                        <div className="app-amount-keypad full" aria-label={tr('numberPad')}>
                            {["1", "2", "3", "4", "5", "6", "7", "8", "9", ",", "0", "backspace"].map(key =>
                                <button type="button" key={key} aria-label={key === "backspace" ? tr('deleteLastDigit') : key} onMouseDown={event => event.preventDefault()} onClick={() => appendAmountKey(key)}>{key === "backspace" ? <span className="btn-icon">⌫</span> : key}</button>)}
                        </div>
                        <input type="hidden" name="vatRate" value={isDeclared ? vatRate : "0"}/>
                        {isTaxContribution || isPayroll ? <input type="hidden" name="isDeclared" value="false"/> : null}
                        {(isPayroll || isTaxContribution) &&
                            <ExpenseProfitControl checked={affectsFiscalProfit} onChange={setAffectsFiscalProfit}/>}
                        {isPayroll ? <div className="form-section-grid full payroll-money-fields">
                            <FormField label={tr('extraPay')} icon="+"><MoneyInput name="payrollExtraCompensation" value={payrollExtraCompensation} onValueChange={setPayrollExtraCompensation}/></FormField>
                            <FormField label={tr('grossPay')} icon="€"><MoneyInput name="payrollGrossAmount" value={payrollGrossAmount} onValueChange={setPayrollGrossAmount}/></FormField>
                            <FormField label={tr('totalEmployerCost')} icon="€"><MoneyInput name="payrollEmployerCost" value={payrollEmployerCost} onValueChange={setPayrollEmployerCost}/></FormField>
                        </div> : null}
                        {!isTaxContribution && !isPayroll && <AmountFiscalOptions mobile disabled={isSubmitting} fiscal={isDeclared} vatRate={vatRate} onFiscalChange={value => {updateDeclared(value); focusAmount();}} onVatChange={value => {vatRateTouchedRef.current = true; setVatRate(value); focusAmount();}}/>}
                    </div>
                </div>
            </details>

            {!isTaxContribution && !isPayroll ? <details className="form-section full recurring-form-section recurring-fiscal-section app-form-wizard-step app-form-wizard-step-4" open>
                <summary>
                    <span className="info-label-row"><span>{tr('accounting')}</span><InfoHint compactOnly title={tr('accounting')}>{tr('invoiceAndAccountingPeriod')}</InfoHint></span><small className="info-hint-desktop-text">{tr('invoiceAndAccountingPeriod')}</small>
                </summary>

                <div className="form-section-grid accounting-fields-grid">
                    <FormField label={tr('invoice')} icon="▤">
                        <InvoiceTypeSwitch value={!isDeclared ? 'none' : hasElectronicInvoice ? 'electronic' : 'pdf'}
                            allowNone={false} disabled={!isDeclared || isSubmitting}
                            onChange={value => setHasElectronicInvoice(value === 'electronic')}/>
                        <input type="hidden" name="hasElectronicInvoice" value={String(isDeclared && hasElectronicInvoice)}/>
                    </FormField>
                    <BillingPeriodChoices label={tr('accountingPeriod')} customLabel={tr('setMonth')} value={billingPeriodMode}
                                          disabled={!isDeclared} onChange={setBillingPeriodMode}/>
                    {billingPeriodMode === "CUSTOM_MONTH" && isDeclared ?
                        <SelectField label={tr('accountingMonth')} className="recurring-billing-month-field full" icon="▦" name="billingMonth" value={billingMonth} onChange={setBillingMonth} options={monthOptions.map(([value, label]) => ({
                            value,
                            label
                        }))}/> : null}
                </div>
            </details> : null}

            <details className="form-section full recurring-form-section recurring-payment-section app-form-wizard-step app-form-wizard-step-5" open>
                <summary>
                    <span className="info-label-row"><span>{tr('payment')}</span><InfoHint compactOnly title={tr('payment')}>{tr('automationChannelAndBank')}</InfoHint></span><small className="info-hint-desktop-text">{tr('automationChannelAndBank')}</small>
                </summary>
                <div className="form-section-grid recurring-form-section-grid">
                    <div className="switch-toggle-field recurring-switch-control recurring-accrual-toggle hidden-md-down">
                        <div className="app-form-field-label switch-toggle-field-label">
                            <span className="app-form-field-icon">⇆</span>
                            <span>{tr('autoPayment')}</span>
                            <input type="hidden" name="isAutomaticPayment" value={isAutomaticAccrual ? "true" : "false"}/>
                        </div>
                        <label className="switch">
                            <input
                                type="checkbox"
                                aria-label={tr('automaticPayment')}
                                checked={isAutomaticAccrual}
                                onChange={(event) => setIsAutomaticAccrual(event.currentTarget.checked)}
                            />
                            <span className="slider"/>
                            <small className="text-muted">{isAutomaticAccrual ? tr('automatic') : tr('manual')}</small>
                        </label>
                    </div>

                    <div className="switch-toggle-field switch-inline wide recurring-switch-control recurring-accrual-toggle hidden-md-up full">
                        <div className="app-form-field-label switch-toggle-field-label">
                            <span className="app-form-field-icon">⇆</span>
                            <span>{tr('autoPayment')}</span>
                            <input type="hidden" name="isAutomaticPayment" value={isAutomaticAccrual ? "true" : "false"}/>
                        </div>
                        <label className="switch">
                            <small className="text-muted">{isAutomaticAccrual ? tr('automatic') : tr('manual')}</small>
                            <input
                                type="checkbox"
                                aria-label={tr('automaticPayment')}
                                checked={isAutomaticAccrual}
                                onChange={(event) => setIsAutomaticAccrual(event.currentTarget.checked)}
                            />
                            <span className="slider"/>
                        </label>
                    </div>

                    <SelectField label={tr('paymentChannel2')} className="flex-grow" icon="▣" name="paymentMethodId" value={paymentMethodId} disabled={!isAutomaticAccrual} required={isAutomaticAccrual}
                                 onChange={(nextPaymentMethodId) => {
                                     const nextPaymentMethodName = paymentMethods.find(method => String(method.id) === nextPaymentMethodId)?.name ?? "";
                                     setPaymentMethodId(nextPaymentMethodId);
                                     if (isCashChannel(nextPaymentMethodName) && cashBankIdValue) {
                                         setBankId(cashBankIdValue);
                                     } else if (isCashChannel(selectedPaymentMethodName)) {
                                         setBankId(banks.find(bank => bank.isPrimary)?.id.toString() ?? "");
                                     }
                                 }}
                                 options={[{
                                     value: "",
                                     label: tr('selectChannel')
                                 }, ...paymentMethods.map(method => ({
                                     value: method.id,
                                     label: `${method.icon ?? '•'} ${method.name}`
                                 }))]}
                    />
                    {cashBankLocked ? <input type="hidden" name="bankId" value={cashBankIdValue}/> : null}
                    <SelectField label={tr('bank')} className="flex-grow" icon="▥" name="bankId" value={cashBankLocked ? cashBankIdValue : bankId} disabled={!isAutomaticAccrual || cashBankLocked} required={isAutomaticAccrual && !cashBankLocked} onChange={setBankId}
                                 options={[{value: "", label: tr('selectBank')}, ...banks.map(bank => ({
                                     value: bank.id,
                                     label: `${bank.icon ?? '•'} ${bank.name}`
                                 }))]}
                    />
                </div>
            </details>

            <details className="form-section full recurring-form-section recurring-notes-section app-form-wizard-step app-form-wizard-step-6" open={mobileStep === 6}>
                <summary>
                    <span className="info-label-row"><span>{tr('notes')}</span><InfoHint compactOnly title={tr('notes')}>{tr('optionalInternalNotes')}</InfoHint></span><small className="info-hint-desktop-text">{tr('optionalInternalNotes')}</small>
                </summary>
                <div className="form-section-stack">
                    <section className="recurring-review-summary record-review-step" aria-label={tr('recurringExpenseSummary')}>
                        <div className="record-review-heading">
                            <div><span className="record-review-kicker">{tr('reviewBeforeSaving')}</span>
                                <h3>{tr('recurrenceSummary')}</h3></div>
                            <strong>€ {Number(normalizedAmount || 0).toLocaleString(locale, {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2
                            })}</strong>
                        </div>
                        <div className="record-review-grid">
                            <div className="record-review-item">
                                <i aria-hidden="true">◷</i><span>{tr('startDate')}<strong>{startDate ? formatCompactDate(startDate, locale) : tr('notSpecified2')}</strong></span>
                            </div>
                            <div className="record-review-item">
                                <i aria-hidden="true">⌛</i><span>{tr('endDate')}<strong>{hasEndDate && endDate ? formatCompactDate(endDate, locale) : tr('noEndDate')}</strong></span>
                            </div>
                            <div className="record-review-item"><i aria-hidden="true">↻</i><span>{tr('recurrence')}<strong>{({
                                WEEKLY: tr('weekly'), MONTHLY: tr('monthly'),
                                EVERY_2_MONTHS: tr('every2Months'),
                                EVERY_3_MONTHS: tr('every3Months'),
                                EVERY_6_MONTHS: tr('every6Months'),
                                YEARLY: tr('yearly'),
                                EVERY_2_YEARS: tr('every2Years')
                            } as Record<string, string>)[cadence]} · {cadence === "WEEKLY" ? weekdayLabel(dueDay, locale) : tr('recordDay', {day: dueDay})}{isYearly ? ` ${monthOptions.find(([value]) => String(value) === dueMonth)?.[1] ?? ""}` : ""}</strong></span>
                            </div>
                            <div className="record-review-item">
                                <i aria-hidden="true">◷</i><span>{tr('generation')}<strong>{generationTimingOptions.find(option => option.value === generationTiming)?.label ?? tr('firstOfTheMonth')}</strong></span>
                            </div>
                            <div className="record-review-item wide">
                                {isPayroll ? <>
                                    <i aria-hidden="true">♙</i><span>{tr('employee')}<strong>{employee ? `${employee.firstName} ${employee.lastName}` : tr('notSpecified')}</strong></span>
                                </> : isTaxContribution ? <>
                                    <i aria-hidden="true">⌂</i><span>{tr('taxAuthority')}<strong>{authority?.name || tr('notSpecified')}</strong></span>
                                </> : <>
                                    <i aria-hidden="true">◎</i><span>{tr('supplier')}<strong>{supplierName || tr('notSpecified')}</strong></span>
                                </>}
                            </div>
                            <div className="record-review-item wide">
                                <i aria-hidden="true">◇</i><span>{tr('category')}<strong>{categories.find(category => String(category.id) === categoryId)?.name ?? tr('notSpecified2')}</strong></span>
                            </div>
                            <div className="record-review-item wide">
                                <i aria-hidden="true">≡</i><span>{tr('description')}<strong>{description || tr('notSpecified2')}</strong></span>
                            </div>
                            <div className="record-review-item">
                                <i aria-hidden="true">%</i><span>{tr('taxVat')}<strong>{isPayroll || isTaxContribution ? tr('vatNotApplicable', {v0: affectsFiscalProfit ? tr('included') : tr('excluded')}) : isDeclared ? tr('yes2', {v0: vatRate}) : tr('no0')}</strong></span>
                            </div>
                            <div className="record-review-item">
                                <i aria-hidden="true">▤</i><span>{tr('invoice')}<strong>{!isDeclared ? tr('notRequired') : hasElectronicInvoice ? tr('electronic') : "PDF"}</strong></span>
                            </div>
                            <div className="record-review-item wide">
                                <i aria-hidden="true">€</i><span>{tr('payment')}<strong>{isAutomaticAccrual ? `${selectedPaymentMethodName || tr('channelUnspecified')} · ${banks.find(bank => String(bank.id) === bankId)?.name ?? tr('bankUnspecified')}` : tr('manual')}</strong></span>
                            </div>
                        </div>
                    </section>
                    <FormField className="full" label={tr('notes')} icon="≡" htmlFor={notesId}>
                        <textarea id={notesId} name="notes" rows={3} value={notes} onChange={event => setNotes(event.currentTarget.value)}/>
                    </FormField>
                </div>
            </details>

            {!hideMobileActions ? <MobileFormStickyActions
                currentStep={choosingType ? 1 : separateMobileTypeStep || onBackToType ? stepNumber : mobileStep}
                submitStep={separateMobileTypeStep || onBackToType ? totalSteps : 6}
                onBack={() => {
                    if (mobileStep === 1 && separateMobileTypeStep) setTypeConfirmed(false);
                    else if (mobileStep === 1 && onBackToType) onBackToType();
                    else goToMobileStep(mobileStep - 1);
                }}
                onNext={choosingType ? () => setTypeConfirmed(true) : nextMobileStep}
                onCancel={onCancel}
                cancelHref={cancelHref}
                submitLabel={tr('saveExpense')}
                isSubmitting={isSubmitting}
                nextDisabled={mobileStep === 2 && (!Number.isFinite(amountValue) || amountValue <= 0)}
                error={submitError}
            /> : null}

            <div className="actions-row full form-actions-row form-sticky-actions">
                {submitError ? <p className="inline-warning full">{submitError}</p> : null}
                <button className="btn btn-lg btn-primary" type="submit" disabled={isSubmitting}>
                    <span className="btn-icon">✓</span> {isSubmitting ? tr('saving2') : tr('saveExpense')}</button>
                {onCancel ? (
                    <button type="button" className="btn btn-lg btn-default" onClick={onCancel}>
                        <span className="btn-icon">×</span> {tr('cancel')}</button>
                ) : cancelHref ? (
                    <Link data-page-transition="backward" className="btn btn-lg btn-default" href={cancelHref}><span className="btn-icon">×</span> {tr('cancel')}</Link>
                ) : null}
            </div>
        </form>
    );

    if (!separateMobileTypeStep) return form;
    return <div className={typeConfirmed ? "expense-creation-stage is-confirmed" : "expense-creation-stage"}>
        <EntryTypeStep totalSteps={totalSteps} confirmed={typeConfirmed}>{typeChoice(true)}</EntryTypeStep>
        <div className="expense-creation-form-stage">{form}</div>
    </div>;
}
