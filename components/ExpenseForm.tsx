"use client";

import {partialInvoiceAmount, remainingToInvoice} from '@/lib/expense-invoice';
import {reportUploadedFiles} from '@/components/UploadFeedback';
import FileDropField from '@/components/FileDropField';
import ExpenseProfitControl from '@/components/ExpenseProfitControl';
import AmountFiscalOptions from '@/components/AmountFiscalOptions';
import PartialInvoiceField from '@/components/PartialInvoiceField';
import ExpenseAccountingFields from '@/components/ExpenseAccountingFields';
import Link from 'next/link';
import InfoHint from '@/components/InfoHint';
import LinkedRecordFields from '@/components/LinkedRecordFields';

import {type FormEvent, type ReactNode, useEffect, useMemo, useRef, useState} from "react";
import {categoryIcon, formatPeriod} from "@/lib/expense-ui";
import {DateField, FormField, MonthField, SelectField} from "@/components/FormControls";
import {CurrencyInput} from "@/components/CurrencyInput";
import {useCompanyTimeZone} from '@/components/CompanyTimeZoneProvider';
import {dateInputInTimeZone, monthInputInTimeZone} from '@/lib/company-time';
import {applyCurrencyInputKeyWithState, formatCurrencyInput, resetCurrencyInput} from "@/lib/currency-input";
import EmployeeAutocomplete from "@/components/EmployeeAutocomplete";
import DescriptionAutocomplete from "@/components/DescriptionAutocomplete";
import SupplierCreateModal from "@/components/SupplierCreateModal";
import MobileFormStickyActions from "@/components/MobileFormStickyActions";
import {resolveSupplierDefaultVatRate} from '@/lib/supplier-defaults';
import {formatItalianCompactDate} from '@/lib/date-format';
import ExpenseTypeChoice, {type ExpenseCreationType} from '@/components/ExpenseTypeChoice';

type Option = {
    id: number;
    code?: string;
    name: string;
    icon?: string | null;
    isFallback?: boolean | null;
    isPrimary?: boolean;
    systemRole?: string | null;
    isExpenseDefault?: boolean;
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
    swift?: string | null;
    internalNotes?: string | null;
    systemRole?: string | null;
    defaultExpenseCategoryId?: number | null;
    defaultVatRate?: string | number | { toString(): string } | null;
};
type EmployeeOption = {
    id: number;
    firstName: string;
    lastName: string;
    employeeCode?: string | null;
    status: "ACTIVE" | "INACTIVE"
};
type TaxAuthorityOption = {
    id: number;
    name: string;
    kind: string;
    defaultDescription?: string | null;
    defaultExpenseCategoryId?: number | null
};
type PaymentRow = {
    key: number;
    id?: number;
    paymentDate: string;
    paymentMethodId: string;
    bankId: string;
    amount: string;
    amountTouched: boolean;
};

type InitialPayment = {
    id?: number;
    paymentDate?: string | Date | null;
    paymentMethodId?: number | null;
    bankId?: number | null;
    amount?: string | number | { toString(): string } | null;
};

type InitialExpense = {
    id?: number;
    receivedDate?: string | Date | null;
    dueDate?: string | Date | null;
    supplierId?: number | null;
    taxAuthorityId?: number | null;
    employeeId?: number | null;
    merchant?: string | null;
    categoryId?: number | null;
    description?: string | null;
    amount?: string | number | { toString(): string } | null;
    vatRate?: string | number | { toString(): string } | null;
    paymentStatus?: string | null;
    month?: number;
    year?: number;
    hasElectronicInvoice?: boolean;
    invoiceStatus?: string | null;
    invoicedAmount?: string | number | null;
    isDeclared?: boolean;
    isRecurring?: boolean;
    expenseType?: "STANDARD" | "VAT_SETTLEMENT" | "COUNTER" | "TAX_CONTRIBUTION" | "PAYROLL";
    payrollNetAmount?: string | number | { toString(): string } | null;
    payrollExtraCompensation?: string | number | { toString(): string } | null;
    payrollGrossAmount?: string | number | { toString(): string } | null;
    payrollEmployerCost?: string | number | { toString(): string } | null;
    payrollPeriodStart?: string | Date | null;
    payrollPeriodEnd?: string | Date | null;
    affectsFiscalProfit?: boolean;
    payments?: InitialPayment[];
    notes?: string | null;
    attachments?: Array<{
        id: number;
        originalName: string;
        sizeBytes?: number | null;
        type: AttachmentType;
    }>;
};

type AttachmentType = "INVOICE" | "DOCUMENT" | "PAYMENT_RECEIPT";

const attachmentTypeOptions: Array<{ value: AttachmentType; label: string; icon: string }> = [
    {value: "INVOICE", label: "Fattura", icon: "▤"},
    {value: "DOCUMENT", label: "Documento", icon: "📄"},
    {value: "PAYMENT_RECEIPT", label: "Ricevuta pagamento", icon: "✓"},
];

type Props = {
    categories: Option[];
    banks: Option[];
    paymentMethods: Option[];
    suppliers?: SupplierOption[];
    employees?: EmployeeOption[];
    initialExpense?: InitialExpense;
    action?: string;
    title?: string;
    submitLabel?: string;
    onCancel?: () => void;
    onSubmitData?: (data: FormData) => void;
    mobileConversion?: {target: string; busy: boolean; generated?: boolean; onSave: (data: FormData) => void};
    preserveLinkedRecords?: boolean;
    onSaved?: () => void;
    onDeletePayment?: (paymentId: number) => Promise<void>;
    cancelHref?: string;
    onSwitchToRecurring?: () => void;
    onExpenseTypeChange?: (type: "counter" | "single" | "vat" | "tax" | "payroll") => void;
    accountingOnly?: boolean;
    initialMobileStep?: number;
    mobileStepOffset?: number;
    onBackToType?: () => void;
    openNewPayment?: boolean;
    initialOpenPaymentId?: number;
    focusAttachments?: boolean;
    hideMobileActions?: boolean;
    hideTypeChoice?: boolean;
    recurrenceControl?: ReactNode;
};

function toDateInput(value?: string | Date | null) {
    if (!value) return "";
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return date.toISOString().slice(0, 10);
}

function addDaysToDateInput(value: string, days: number, fallbackToday: string) {
    const [year, month, day] = value.split("-").map(Number);
    if (!year || !month || !day) value = fallbackToday;
    const [baseYear, baseMonth, baseDay] = value.split("-").map(Number);
    const date = new Date(Date.UTC(baseYear, baseMonth - 1, baseDay + days));
    return date.toISOString().slice(0, 10);
}

function monthInputFromDateInput(value: string) {
    const [year, month] = value.split("-");
    return year && month ? `${year}-${month}` : "";
}

export function lastDayOfMonthInput(value: string) {
    const [year, month] = value.split("-").map(Number);
    if (!year || !month) return "";
    const day = new Date(year, month, 0).getDate();
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function firstDayOfMonthInput(value: string) {
    return /^\d{4}-\d{2}$/.test(value) ? `${value}-01` : "";
}

const cashChannel = "Cash";
const cashBankName = "Cassa";

function normalizeMoney(value: unknown) {
    if (value === null || value === undefined) return "";
    return String(value).replace(",", ".");
}

function formatEuro(value: number) {
    return new Intl.NumberFormat("it-IT", {
        style: "currency",
        currency: "EUR",
    }).format(value || 0);
}

function formatDateInputLabel(value: string) {
    return formatItalianCompactDate(value);
}

function emptyPaymentRow(key: number, today: string): PaymentRow {
    return {
        key,
        paymentDate: today,
        paymentMethodId: "",
        bankId: "",
        amount: "",
        amountTouched: false,
    };
}

function findOptionId(options: Option[], id?: number | null) {
    if (id && options.some(option => option.id === id)) return String(id);
    return "";
}

function paymentRowFromInitial(
    payment: InitialPayment,
    index: number,
    paymentMethods: Option[],
): PaymentRow {
    return {
        key: payment.id ?? Date.now() + index,
        id: payment.id,
        paymentDate: toDateInput(payment.paymentDate),
        paymentMethodId: findOptionId(paymentMethods, payment.paymentMethodId),
        bankId: payment.bankId ? String(payment.bankId) : "",
        amount: normalizeMoney(payment.amount),
        amountTouched: true,
    };
}

function isPaymentComplete(row: PaymentRow) {
    return Boolean(
        row.paymentDate &&
        row.paymentMethodId &&
        row.bankId &&
        Number(row.amount || 0) > 0
    );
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
            <CurrencyInput ref={inputRef} clearable {...props}/>
        </div>
    );
}

function SupplierAutocomplete({
                                  suppliers = [],
                                  initialSupplierId,
                                  initialMerchant,
                                  onSupplierSelected,
                                  onSupplierValueChange,
                                  categories = [],
                                  label = "Esercente",
                              }: {
    suppliers?: SupplierOption[];
    initialSupplierId?: number | null;
    initialMerchant?: string | null;
    onSupplierSelected?: (supplier: SupplierOption) => void;
    onSupplierValueChange?: (value: string) => void;
    categories?: Option[];
    label?: string;
}) {
    const initial =
        suppliers.find((supplier) => supplier.id === initialSupplierId) ?? null;
    const [query, setQuery] = useState(
        initial?.businessName ?? initialMerchant ?? "",
    );
    const [selected, setSelected] = useState<SupplierOption | null>(initial);
    const [results, setResults] = useState<SupplierOption[]>(
        suppliers.slice(0, 10),
    );
    const [isOpen, setIsOpen] = useState(false);
    const [activeIndex, setActiveIndex] = useState(0);
    const [showCreate, setShowCreate] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handler = (event: MouseEvent) => {
            if (
                containerRef.current &&
                !containerRef.current.contains(event.target as Node)
            )
                setIsOpen(false);
        };
        document.addEventListener("mousedown", handler);
        return () => document.removeEventListener("mousedown", handler);
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        const timer = window.setTimeout(async () => {
            const params = query.trim()
                ? `?search=${encodeURIComponent(query.trim())}`
                : "";
            const response = await fetch(`/api/suppliers${params}`, {
                signal: controller.signal,
            }).catch(() => null);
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
        setIsOpen(false);
        onSupplierValueChange?.(supplier.businessName);
        onSupplierSelected?.(supplier);
    }

    function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
        if (!isOpen && ["ArrowDown", "ArrowUp"].includes(event.key))
            setIsOpen(true);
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
        <div
            className="app-form-field entity-autocomplete entity-autocomplete-wide app-form-wizard-step app-form-wizard-step-3"
            ref={containerRef}>
            <input type="hidden" name="supplierId" value={selected?.id ?? ""}/>
            <input
                type="hidden"
                name="merchant"
                value={selected?.businessName ?? query}
            />


            <div className="app-form-field-label entity-autocomplete-heading">
                <label className="entity-autocomplete-label" htmlFor="expense-supplier-search">
                    <span className="app-form-field-icon" aria-hidden="true">◎</span>
                    <span>{label}</span>
                </label>
                <button
                    type="button"
                    className="btn btn-lg btn-link entity-autocomplete-create mr-22"
                    onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        setShowCreate(true);
                    }}
                >
                    <span className="btn-icon btn-icon-add">＋</span> Nuovo
                </button>
            </div>

            {/*<FormField label="Esercente" icon="◎" className="entity-autocomplete-field" htmlFor="expense-supplier-search">*/}
            <div className="entity-autocomplete-input-row">
                <div className={`app-autocomplete-control ${selected ? "has-selection" : ""}`}>
                    <span className="app-autocomplete-search-icon" aria-hidden="true">⌕</span>
                    <input
                        id="expense-supplier-search"
                        value={query}
                        onChange={(event) => {
                            setQuery(event.target.value);
                            onSupplierValueChange?.(event.target.value);
                            setSelected(null);
                            setIsOpen(true);
                        }}
                        onFocus={() => setIsOpen(true)}
                        onKeyDown={onKeyDown}
                        placeholder="Cerca per ragione sociale o referente"
                        autoComplete="off"
                        role="combobox"
                        aria-expanded={isOpen}
                        aria-autocomplete="list"
                        required
                    />
                    {query ? <button
                        type="button"
                        className="app-autocomplete-clear"
                        aria-label="Cancella fornitore"
                        onClick={() => {
                            setQuery("");
                            onSupplierValueChange?.("");
                            setSelected(null);
                            setResults(suppliers.slice(0, 10));
                            setIsOpen(true);
                        }}
                    ><span className="btn-icon">×</span></button> : null}
                    {isOpen && (
                        <div className="entity-autocomplete-results" role="listbox">
                            {results.length ? (
                                results.map((supplier, index) => (
                                    <button
                                        type="button"
                                        key={supplier.id}
                                        role="option"
                                        aria-selected={index === activeIndex}
                                        className={index === activeIndex ? "active" : ""}
                                        onMouseEnter={() => setActiveIndex(index)}
                                        onMouseDown={(event) => {
                                            event.preventDefault();
                                            selectSupplier(supplier);
                                        }}
                                    >
                                        <strong>{supplier.businessName}</strong>
                                        {supplier.alias && <small>Referente: {supplier.alias}</small>}
                                    </button>
                                ))
                            ) : (
                                <div className="entity-autocomplete-empty">
                                    Nessun fornitore trovato.
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
            {selected ? <div className="app-autocomplete-selection">
                <span aria-hidden="true">✓</span>
                <div><strong>{selected.businessName}</strong>{selected.alias ?
                    <small>{selected.alias}</small> : null}</div>
            </div> : null}
            {/*</FormField>*/}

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

export default function ExpenseForm({
                                        categories,
                                        banks,
                                        paymentMethods,
                                        suppliers = [],
                                        employees = [],
                                        initialExpense,
                                        action = "/api/expenses",
                                        title = "Nuova spesa",
                                        submitLabel = "Salva spesa",
                                        onCancel,
                                        onSubmitData,
                                        mobileConversion,
                                        preserveLinkedRecords = false,
                                        onSaved,
                                        onDeletePayment,
                                        cancelHref,
                                        onSwitchToRecurring,
                                        onExpenseTypeChange,
                                        accountingOnly = false,
                                        initialMobileStep = 1,
                                        mobileStepOffset = 0,
                                        onBackToType,
                                        openNewPayment = false,
                                        initialOpenPaymentId,
                                        focusAttachments = false,
                                        hideMobileActions = false,
                                        hideTypeChoice = false,
                                        recurrenceControl,
                                    }: Props) {
    const timeZone = useCompanyTimeZone();
    const today = dateInputInTimeZone(timeZone);
    const currentBillingPeriod = monthInputInTimeZone(timeZone);
    const [isVatSettlement, setIsVatSettlement] = useState(initialExpense?.expenseType === "VAT_SETTLEMENT");
    const [isTaxContribution, setIsTaxContribution] = useState(initialExpense?.expenseType === "TAX_CONTRIBUTION");
    const [isPayroll, setIsPayroll] = useState(initialExpense?.expenseType === "PAYROLL");
    const [taxAuthorities, setTaxAuthorities] = useState<TaxAuthorityOption[]>([]);
    const [taxAuthorityId, setTaxAuthorityId] = useState(String(initialExpense?.taxAuthorityId ?? ""));
    const isNoVatExpense = isVatSettlement || isTaxContribution || isPayroll;
    const orderDateLabel = isNoVatExpense ? "Data emissione" : "Data ordine";
    const vatSettlementCategory = categories.find(category => category.isVatSettlementDefault);
    const vatSettlementSupplier = suppliers.find(supplier => supplier.systemRole === "VAT_SETTLEMENT");
    const availablePaymentMethods = isVatSettlement
        ? paymentMethods.filter(method => method.systemRole !== "CASH" && !isCashChannel(method.name))
        : paymentMethods;
    const defaultPaymentMethod = availablePaymentMethods.find(method => method.isExpenseDefault) ?? availablePaymentMethods[0];
    const fallbackBank = banks.find(bank => bank.name.toLowerCase() === cashBankName.toLowerCase()) ?? banks.find(bank => bank.isFallback) ?? banks[0];
    const primaryBankIdValue = banks.find(bank => bank.isPrimary)?.id.toString() ?? "";
    const cashBankId = banks.find((bank) => bank.name.toLowerCase() === cashBankName.toLowerCase())?.id;
    const cashBankIdValue = cashBankId ? String(cashBankId) : (fallbackBank ? String(fallbackBank.id) : "");
    const methodName = (methodId: string) => paymentMethods.find(method => String(method.id) === methodId)?.name ?? "";
    const normalizePaymentRow = (row: PaymentRow): PaymentRow =>
        !preserveLinkedRecords && isCashChannel(methodName(row.paymentMethodId)) && cashBankIdValue ? {
            ...row,
            bankId: cashBankIdValue
        } : row;
    const [amount, setAmount] = useState(normalizeMoney(initialExpense?.amount).replace(".", ","));
    const [payrollNetAmount, setPayrollNetAmount] = useState(normalizeMoney(initialExpense?.payrollNetAmount ?? initialExpense?.amount).replace(".", ","));
    const [payrollExtraCompensation, setPayrollExtraCompensation] = useState(normalizeMoney(initialExpense?.payrollExtraCompensation).replace(".", ","));
    const [payrollGrossAmount, setPayrollGrossAmount] = useState(normalizeMoney(initialExpense?.payrollGrossAmount).replace(".", ","));
    const [payrollEmployerCost, setPayrollEmployerCost] = useState(normalizeMoney(initialExpense?.payrollEmployerCost).replace(".", ","));
    const initialSupplier = suppliers.find(supplier => supplier.id === initialExpense?.supplierId);
    const initialSupplierDefaultCategoryId = initialSupplier?.defaultExpenseCategoryId;
    const fallbackCategoryId = categories.find(category => category.code === "DEFAULT")?.id;
    const [categoryId, setCategoryId] = useState(() => String(
        initialExpense?.categoryId
        ?? (initialExpense?.id ? null : initialSupplierDefaultCategoryId)
        ?? (initialExpense?.id ? null : fallbackCategoryId)
        ?? categories[0]?.id
        ?? "",
    ));
    const [vatRate, setVatRate] = useState(
        initialExpense?.vatRate != null
            ? normalizeMoney(initialExpense.vatRate)
            : initialSupplier?.defaultVatRate != null
                ? normalizeMoney(initialSupplier.defaultVatRate)
                : "22",
    );
    const [submitError, setSubmitError] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [mobileStep, setMobileStep] = useState(() => Math.max(1, Math.min(7, initialMobileStep)));
    const [supplierDisplayName, setSupplierDisplayName] = useState(
        suppliers.find(supplier => supplier.id === initialExpense?.supplierId)?.businessName
        ?? initialExpense?.merchant
        ?? "",
    );
    const [employeeId, setEmployeeId] = useState(String(initialExpense?.employeeId ?? ""));
    const [description, setDescription] = useState(initialExpense?.description ?? "");
    const [notes, setNotes] = useState(initialExpense?.notes ?? "");

    useEffect(() => {
        if (!isTaxContribution) return;
        fetch('/api/tax-authorities', {cache: 'no-store'})
            .then(response => response.ok ? response.json() : [])
            .then((records: TaxAuthorityOption[]) => setTaxAuthorities(records))
            .catch(() => setTaxAuthorities([]));
    }, [isTaxContribution]);
    const [selectedAttachments, setSelectedAttachments] = useState<File[]>([]);
    const [selectedAttachmentTypes, setSelectedAttachmentTypes] = useState<AttachmentType[]>([]);
    const [removedAttachmentIds, setRemovedAttachmentIds] = useState<number[]>([]);
    const [existingAttachmentTypes, setExistingAttachmentTypes] = useState<Record<number, AttachmentType>>(
        Object.fromEntries((initialExpense?.attachments ?? []).map(attachment => [attachment.id, attachment.type ?? "DOCUMENT"])),
    );
    const retainedAttachmentCount = (initialExpense?.attachments?.length ?? 0) - removedAttachmentIds.length;
    const attachmentCount = retainedAttachmentCount + selectedAttachments.length;
    const formRef = useRef<HTMLFormElement>(null);
    const amountRef = useRef<HTMLInputElement>(null);
    const attachmentsInputRef = useRef<HTMLInputElement>(null);
    const amountKeyStateRef = useRef<{ separatorDigits: 0 | 1 | null }>({separatorDigits: null});
    const vatRateTouchedRef = useRef(false);
    const didOpenNewPayment = useRef(false);
    const [hasElectronicInvoice, setHasElectronicInvoice] = useState(
        initialExpense?.hasElectronicInvoice ?? true,
    );
    const [isDeclared, setIsDeclared] = useState(
        isNoVatExpense ? false : initialExpense?.isDeclared ?? true,
    );
    const [affectsFiscalProfit, setAffectsFiscalProfit] = useState(
        initialExpense?.affectsFiscalProfit ?? (isTaxContribution || isPayroll),
    );
    const [payments, setPayments] = useState<PaymentRow[]>(
        initialExpense?.payments?.length
            ? initialExpense.payments.map((payment, index) => paymentRowFromInitial(payment, index, paymentMethods)).map(normalizePaymentRow)
            : [],
    );
    const [openPaymentKey, setOpenPaymentKey] = useState<number | null>(() => initialOpenPaymentId ?? null);
    const isPaymentOnlyMode = openNewPayment || initialOpenPaymentId !== undefined;
    const openPaymentRef = useRef<HTMLDivElement | null>(null);
    const attachmentsSectionRef = useRef<HTMLDetailsElement | null>(null);
    const attachmentError = attachmentCount > 5 ? "Puoi caricare massimo 5 allegati complessivi." : "";
    const initialOrderDate = toDateInput(initialExpense?.receivedDate) || today;
    const initialBillingPeriod =
        initialExpense?.year && initialExpense?.month
            ? `${initialExpense.year}-${String(initialExpense.month).padStart(2, "0")}`
            : currentBillingPeriod;
    const [orderDate, setOrderDate] = useState(initialOrderDate);
    const [billingPeriod, setBillingPeriod] = useState(initialBillingPeriod);
    const [payrollPeriodStart, setPayrollPeriodStart] = useState(
        toDateInput(initialExpense?.payrollPeriodStart) || (initialExpense?.id ? "" : firstDayOfMonthInput(initialBillingPeriod)),
    );
    const [payrollPeriodEnd, setPayrollPeriodEnd] = useState(
        toDateInput(initialExpense?.payrollPeriodEnd) || (initialExpense?.id ? "" : lastDayOfMonthInput(initialBillingPeriod)),
    );
    const payrollDescription = useMemo(() => {
        if (!payrollPeriodStart || !payrollPeriodEnd) return "Competenze";
        const start = formatDateInputLabel(payrollPeriodStart);
        const end = formatDateInputLabel(payrollPeriodEnd);
        return payrollPeriodStart === payrollPeriodEnd
            ? `Competenze del ${start}`
            : `Competenze dal ${start} al ${end}`;
    }, [payrollPeriodEnd, payrollPeriodStart]);
    const effectiveDescription = isPayroll ? payrollDescription : description;
    const [dueDate, setDueDate] = useState(
        initialExpense?.dueDate
            ? toDateInput(initialExpense.dueDate)
            : initialExpense?.id
                ? ""
                : addDaysToDateInput(initialOrderDate, 7, today),
    );
    useEffect(() => {
        if (!isVatSettlement || !billingPeriod) return;
        const lastDay = lastDayOfMonthInput(billingPeriod);
        if (!lastDay) return;
        setDueDate(lastDay);
    }, [isVatSettlement, billingPeriod]);
    const [invoicedAmount, setInvoicedAmount] = useState(formatCurrencyInput(initialExpense?.invoicedAmount));
    const [invoiceEdited, setInvoiceEdited] = useState(false);
    const [invoiceStatus, setInvoiceStatus] = useState(
        initialExpense?.invoiceStatus ?? "IN_ATTESA",
    );
    const [isRecurring, setIsRecurring] = useState(
        initialExpense?.isRecurring ?? false,
    );
    const isExistingExpense = Boolean(initialExpense?.id);
    const canEditExpenseType = !isExistingExpense;
    const previewFiscalControls = !isNoVatExpense && !isRecurring;

    const normalizedPayrollNetAmount = payrollNetAmount.replace(",", ".");
    const normalizedPayrollExtraCompensation = payrollExtraCompensation.replace(",", ".");
    const payrollAmountValue = Number(normalizedPayrollNetAmount || 0) + Number(normalizedPayrollExtraCompensation || 0);
    const normalizedAmount = isPayroll ? payrollAmountValue.toFixed(2) : amount.replace(",", ".");
    const amountValue = Number(normalizedAmount || 0);
    const partialInvoice = !isNoVatExpense && isDeclared && invoiceStatus === "PARZIALE";
    // A payment or attachment can be saved without filling a legacy invoice amount.
    const preserveMissingInvoice = (isPaymentOnlyMode || focusAttachments) && !invoiceEdited &&
        initialExpense?.invoiceStatus === "PARZIALE" && initialExpense.invoicedAmount == null && mobileStep !== 5;
    const invoiced = partialInvoice ? partialInvoiceAmount(invoicedAmount, amountValue) : null;
    const activeVatRate = isDeclared ? Number(vatRate || 0) : 0;
    const netAmount = activeVatRate > 0 ? amountValue / (1 + activeVatRate / 100) : amountValue;
    const paidAmountValue = payments.reduce(
        (sum, row) => sum + Number(row.amount || 0),
        0,
    );
    const residual = Math.max(0, amountValue - paidAmountValue);
    const computedPaymentStatus =
        paidAmountValue <= 0
            ? "DA_PAGARE"
            : paidAmountValue >= amountValue && amountValue > 0
                ? "COMPLETATO"
                : "PAGATO_PARZIALMENTE";
    const computedPaymentStatusInfo =
        computedPaymentStatus === "COMPLETATO"
            ? {icon: "✅", label: "Completato", className: "text-ok"}
            : computedPaymentStatus === "PAGATO_PARZIALMENTE"
                ? {icon: "🟡", label: "Pagato parzialmente", className: "text-warning"}
                : {icon: "⚪", label: "Non pagato", className: "text-critical"};
    const selectedCategory = isVatSettlement
        ? vatSettlementCategory
        : categories.find(category => String(category.id) === categoryId);
    const selectedEmployee = employees.find(employee => String(employee.id) === employeeId);
    const currentSupplierName = isPayroll
        ? selectedEmployee ? `${selectedEmployee.lastName} ${selectedEmployee.firstName}` : "Non indicato"
        : isVatSettlement
            ? vatSettlementSupplier?.businessName ?? "Non configurato"
            : supplierDisplayName || "Non indicato";
    const canAddPayment =
        payments.length === 0 || isPaymentComplete(payments[payments.length - 1]);

    const invoiceStatuses = useMemo(
        () => {
            const base = [
                ["IN_ATTESA", "⏳ In attesa"],
                ["PARZIALE", "◐ Fatturato parzialmente"],
                ["RICEVUTA", "✅ Emessa"],
                ["CONTESTAZIONE", "⚠️ Contestazione"],
            ];
            return [["NON_PREVISTA", "Non prevista"], ...base];
        },
        [],
    );
    const currentInvoiceStatusLabel = invoiceStatuses.find(([value]) => value === invoiceStatus)?.[1] ?? invoiceStatus;

    useEffect(() => {
        if (!isDeclared) {
            setHasElectronicInvoice(false);
            setInvoiceStatus("NON_PREVISTA");
        }
    }, [isDeclared, invoiceStatus]);

    useEffect(() => {
        if (!hasElectronicInvoice && !isDeclared) {
            setInvoiceStatus("NON_PREVISTA");
        }
    }, [hasElectronicInvoice, isDeclared, invoiceStatus]);

    useEffect(() => {
        if (hasElectronicInvoice && invoiceStatus === "NON_PREVISTA") {
            setInvoiceStatus("IN_ATTESA");
        }
    }, [hasElectronicInvoice, invoiceStatus]);

    function handleAmountChange(value: string) {
        setAmount(formatCurrencyInput(value));
        amountRef.current?.setCustomValidity("");
    }

    function appendAmountKey(key: string) {
        if (isPayroll) setPayrollNetAmount(current => applyCurrencyInputKeyWithState(current, key, amountKeyStateRef.current));
        else setAmount(current => applyCurrencyInputKeyWithState(current, key, amountKeyStateRef.current));
        amountRef.current?.setCustomValidity("");
        focusAmount();
    }

    function focusAmount() {
        window.requestAnimationFrame(() => amountRef.current?.focus({preventScroll: true}));
    }

    useEffect(() => {
        if (mobileStep === 2 && window.matchMedia("(max-width: 900px)").matches) focusAmount();
    }, [mobileStep]);

    function updateDeclared(checked: boolean) {
        setIsDeclared(checked);
        if (!checked) {
            setVatRate("0");
            setHasElectronicInvoice(false);
            setInvoiceStatus("NON_PREVISTA");
        } else if (vatRate === "0") {
            setVatRate("22");
        }
    }

    function goToMobileStep(nextStep: number) {
        setMobileStep(Math.max(1, Math.min(7, nextStep)));
        window.requestAnimationFrame(() => {
            const scrollContainer = formRef.current?.closest<HTMLElement>(".modal-card");
            if (scrollContainer) scrollContainer.scrollTo({top: 0, behavior: "auto"});
            window.scrollTo({top: 0, behavior: "auto"});
        });
    }

    function validateMobileStep() {
        if (mobileStep === 2 && (!Number.isFinite(amountValue) || amountValue <= 0)) {
            amountRef.current?.setCustomValidity("Inserisci un importo maggiore di zero.");
            amountRef.current?.reportValidity();
            amountRef.current?.focus();
            return false;
        }
        const stepElements = Array.from(formRef.current?.querySelectorAll<HTMLElement>(`.app-form-wizard-step-${mobileStep}`) ?? []);
        if (!stepElements.length) return true;
        const fields = stepElements.flatMap(step =>
            Array.from(step.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea")),
        );
        const invalid = fields.find(field => !field.disabled && !field.checkValidity());
        if (invalid) {
            invalid.reportValidity();
            invalid.focus();
            return false;
        }
        if (mobileStep === 4 && !preserveLinkedRecords && !canAddPayment) {
            openPaymentRef.current?.scrollIntoView({behavior: "smooth", block: "center"});
            return false;
        }
        return true;
    }

    function nextMobileStep() {
        if (!validateMobileStep()) return;
        goToMobileStep(isNoVatExpense && mobileStep === 4 ? 6 : mobileStep + 1);
    }

    function previousMobileStep() {
        if (mobileStep === 1 && onBackToType) {
            onBackToType();
            return;
        }
        goToMobileStep(isNoVatExpense && mobileStep === 6 ? 4 : mobileStep - 1);
    }

    function updatePayment(index: number, patch: Partial<PaymentRow>) {
        setPayments((rows) =>
            rows.map((row, i) => {
                if (i !== index) return row;
                const next = {...row, ...patch};
                const nextMethodName = methodName(next.paymentMethodId);
                if ("paymentMethodId" in patch && isCashChannel(nextMethodName) && cashBankIdValue) {
                    next.bankId = cashBankIdValue;
                } else if (
                    "paymentMethodId" in patch
                    && isCashChannel(methodName(row.paymentMethodId))
                    && primaryBankIdValue
                ) {
                    next.bankId = primaryBankIdValue;
                }
                return next;
            }),
        );
    }

    function paymentAvailableAmount(index: number) {
        const otherPayments = payments.reduce(
            (sum, row, rowIndex) => rowIndex === index ? sum : sum + Number(row.amount || 0),
            0,
        );
        return Math.max(0, amountValue - otherPayments);
    }

    function setPaymentPercentage(index: number, percentage: number) {
        const nextAmount = paymentAvailableAmount(index) * percentage / 100;
        updatePayment(index, {
            amount: nextAmount > 0 ? nextAmount.toFixed(2) : "",
            amountTouched: true,
        });
    }

    useEffect(() => {
        if (!openPaymentKey) return;
        window.requestAnimationFrame(() => {
            openPaymentRef.current?.scrollIntoView({
                behavior: "smooth",
                block: "center",
            });
        });
    }, [openPaymentKey]);

    useEffect(() => {
        if (!focusAttachments) return;
        window.requestAnimationFrame(() => {
            attachmentsSectionRef.current?.scrollIntoView({
                behavior: "smooth",
                block: "center",
            });
        });
    }, [focusAttachments]);

    function addPaymentRow() {
        if (!canAddPayment) return;
        const key = Date.now();
        const currentPaidAmount = payments.reduce(
            (sum, row) => sum + Number(row.amount || 0),
            0,
        );
        const nextResidual = Math.max(0, amountValue - currentPaidAmount);
        const suggestedAmount = nextResidual > 0 ? nextResidual.toFixed(2) : "";
        setPayments((rows) => [
            ...rows,
            normalizePaymentRow({
                ...emptyPaymentRow(key, today),
                paymentMethodId: defaultPaymentMethod ? String(defaultPaymentMethod.id) : "",
                bankId: primaryBankIdValue,
                amount: suggestedAmount,
                amountTouched: Boolean(suggestedAmount),
            }),
        ]);
        setOpenPaymentKey(key);
    }

    useEffect(() => {
        if (!openNewPayment || didOpenNewPayment.current) return;
        didOpenNewPayment.current = true;
        addPaymentRow();
    }, [openNewPayment]);

    async function removePaymentRow(index: number) {
        if (isSubmitting) return;
        const payment = payments[index];
        if (payment?.id && !window.confirm("Eliminare questo pagamento?")) return;
        if (payment?.id && onDeletePayment) {
            setSubmitError("");
            setIsSubmitting(true);
            try {
                await onDeletePayment(payment.id);
            } catch (error) {
                setSubmitError(error instanceof Error ? error.message : "Errore durante l’eliminazione del pagamento. Riprova.");
                setIsSubmitting(false);
            }
            return;
        }
        setPayments((rows) => rows.filter((_, i) => i !== index));
        if (payment?.key === openPaymentKey) setOpenPaymentKey(null);
    }

    function removeSelectedAttachment(index: number) {
        const nextFiles = selectedAttachments.filter((_, itemIndex) => itemIndex !== index);
        const transfer = new DataTransfer();
        nextFiles.forEach(file => transfer.items.add(file));
        if (attachmentsInputRef.current) attachmentsInputRef.current.files = transfer.files;
        setSelectedAttachments(nextFiles);
        setSelectedAttachmentTypes(current => current.filter((_, itemIndex) => itemIndex !== index));
    }

    function removeExistingAttachment(id: number) {
        setRemovedAttachmentIds(current => [...current, id]);
    }

    function renderPaymentHiddenInputs(payment: PaymentRow) {
        const cashBankLocked = !preserveLinkedRecords && isCashChannel(methodName(payment.paymentMethodId)) && cashBankIdValue;
        return (
            <>
                <input type="hidden" name="paymentId[]" value={payment.id ?? ""}/>
                <input type="hidden" name="paymentDate[]" value={payment.paymentDate}/>
                <input type="hidden" name="paymentMethodId[]" value={payment.paymentMethodId}/>
                <input type="hidden" name="paymentBankId[]" value={cashBankLocked ? cashBankIdValue : payment.bankId}/>
                <input type="hidden" name="paymentAmount[]" value={payment.amount}/>
            </>
        );
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        if (isSubmitting) {
            event.preventDefault();
            return;
        }
        setSubmitError("");
        if (accountingOnly && partialInvoice && invoiced === null) {
            event.preventDefault();
            event.currentTarget.querySelector<HTMLInputElement>('.partial-invoice-field input[type="text"]')?.reportValidity();
            return;
        }
        if (accountingOnly && !/^\d{4}-(0[1-9]|1[0-2])$/.test(billingPeriod)) {
            event.preventDefault();
            setSubmitError("Seleziona un periodo contabile valido.");
            return;
        }
        const mobile = window.matchMedia("(max-width: 900px)").matches;
        if (mobile) {
            if (isPaymentOnlyMode || accountingOnly) {
                if (accountingOnly ? !/^\d{4}-(0[1-9]|1[0-2])$/.test(billingPeriod) : !validateMobileStep()) {
                    event.preventDefault();
                    return;
                }
            } else if (mobileStep < 6) {
                event.preventDefault();
                nextMobileStep();
                return;
            }
        }
        if (!accountingOnly && !preserveLinkedRecords && payments.some(payment => Number(payment.amount || 0) > 0 && !payment.paymentDate)) {
            event.preventDefault();
            setSubmitError('Inserisci la data di ogni pagamento.');
            return;
        }
        if (isPayroll && paidAmountValue > amountValue + 0.005) {
            event.preventDefault();
            setSubmitError(`I pagamenti registrati (${formatEuro(paidAmountValue)}) superano il totale da corrispondere (${formatEuro(amountValue)}, netto più compensi extra). Controlla gli importi prima di salvare.`);
            return;
        }
        const submitData = mobile && mobileStep === 6 && mobileConversion ? mobileConversion.onSave : onSubmitData;
        if (submitData) {
            event.preventDefault();
            submitData(new FormData(event.currentTarget));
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
                let message = "Impossibile salvare la spesa.";
                try {
                    const payload = await response.json();
                    message = payload?.error || message;
                } catch {
                    // Non-JSON responses keep the generic message.
                }
                throw new Error(message);
            }
            reportUploadedFiles(selectedAttachments);
            onSaved();
        } catch (error) {
            setSubmitError(error instanceof Error ? error.message : "Impossibile salvare la spesa.");
        } finally {
            setIsSubmitting(false);
        }
    }

    function selectExpenseType(type: ExpenseCreationType) {
        setIsRecurring(type === "recurring");
        setIsVatSettlement(type === "vat");
        setIsTaxContribution(type === "tax");
        setIsPayroll(type === "payroll");
        if (type === "tax" || type === "payroll") {
            setIsDeclared(false);
            setVatRate("0");
            setHasElectronicInvoice(false);
            setInvoiceStatus("NON_PREVISTA");
            setAffectsFiscalProfit(true);
        }
        if (type === "recurring") onSwitchToRecurring?.();
        else onExpenseTypeChange?.(type);
    }

    const mobileVatButtons = !isNoVatExpense &&
        <div className={previewFiscalControls ? "btn-group" : "app-vat-rate-buttons vat-buttons-mobile"} role="group"
             aria-label="Aliquota IVA">
            {!previewFiscalControls && <label>Aliquota IVA</label>}
            {["0", "4", "10", "22"].map(rate => <button type="button" key={rate}
                                                        className={previewFiscalControls ? `btn btn-lg ${vatRate === rate ? "btn-primary" : "btn-default"}` : vatRate === rate ? "is-selected" : ""}
                                                        disabled={!isDeclared}
                                                        aria-pressed={vatRate === rate}
                                                        onMouseDown={event => event.preventDefault()}
                                                        onClick={() => {
                                                            vatRateTouchedRef.current = true;
                                                            setVatRate(rate);
                                                            focusAmount();
                                                        }}>{rate}%</button>)}
        </div>;

    return (
        <form
            ref={formRef}
            className={`form app-record-form single-expense-form${accountingOnly ? " accounting-only" : ""}${previewFiscalControls ? " single-expense-keypad-preview" : ""} app-form-wizard app-form-wizard-current-${mobileStep} ${mobileStepOffset ? "expense-type-step-external" : ""}`}
            action={action}
            method="post"
            noValidate={accountingOnly}
            encType="multipart/form-data"
            onSubmit={handleSubmit}
            data-in-place-submit={onSaved || onSubmitData ? "true" : undefined}
        >
            {accountingOnly && <>
                <input type="hidden" name="bulkAction" value="change_accounting"/>
                <input type="hidden" name="ids" value={initialExpense?.id ?? ""}/>
                <input type="hidden" name="updateInvoiceStatus" value="true"/>
                <input type="hidden" name="updateBillingPeriod" value="true"/>
                <input type="hidden" name="updateElectronicInvoice" value="true"/>
                <input type="hidden" name="electronicInvoice" value={String(isDeclared && hasElectronicInvoice)}/>
            </>}
            <div className="app-form-wizard-header full">
                <div className="app-form-wizard-heading">
                    <span>{mobileStep === 7
                        ? `Passaggio ${isNoVatExpense ? 5 + mobileStepOffset : 6 + mobileStepOffset}bis`
                        : `Passaggio ${(isNoVatExpense && mobileStep === 6 ? 5 : mobileStep) + mobileStepOffset} di ${(isNoVatExpense ? 5 : 6) + mobileStepOffset}`}</span>
                    <strong>
                        <span>{["Date", "Importo", "Dettagli", "Pagamenti", "Contabilità", "Riepilogo", "Allegati"][mobileStep - 1]}</span>
                    </strong>
                </div>
                <InfoHint compactOnly
                          title="Informazioni sul passaggio">{["Date della spesa e periodo di riferimento.", "Importo, IVA e fiscalità. Per gli stipendi, l’importo comprende netto cedolino e compensi extra.", "Fornitore, dipendente o ente, descrizione e categoria della spesa.", "Stato, residuo e movimenti di pagamento.", "Fatturazione e periodo fiscale.", "Controlla i dati prima di salvare.", "Allega fatture, documenti o ricevute in PDF, immagini, XML o P7M."][mobileStep - 1]}</InfoHint>
                <div className="app-form-wizard-progress"
                     aria-label={mobileStep === 7 ? `Allegati` : `Passaggio ${(isNoVatExpense && mobileStep === 6 ? 5 : mobileStep) + mobileStepOffset} di ${(isNoVatExpense ? 5 : 6) + mobileStepOffset}`}>
                    <span
                        style={{width: `${isNoVatExpense ? Math.min((mobileStep === 6 ? 5 : mobileStep) + mobileStepOffset, 5 + mobileStepOffset) / (5 + mobileStepOffset) * 100 : Math.min(mobileStep + mobileStepOffset, 6 + mobileStepOffset) / (6 + mobileStepOffset) * 100}%`}}/>
                </div>
            </div>
            {/*<h2 className="full">{title}</h2>*/}

            {/*<div className="form-sticky-summary full">*/}
            {/*  <div>*/}
            {/*    <span className="muted">Residuo</span>*/}
            {/*    <strong className={residual > 0 ? "text-critical" : "text-ok"}>{formatEuro(residual)}</strong>*/}
            {/*  </div>*/}
            {/*  <div>*/}
            {/*    <span className="muted">Stato</span>*/}
            {/*    <strong className={computedPaymentStatusInfo.className}>{computedPaymentStatusInfo.label}</strong>*/}
            {/*  </div>*/}
            {/*</div>*/}

            <>
                <input type="hidden" name="isRecurring" value={isRecurring ? "true" : "false"}/>
                <input type="hidden" name="expenseType"
                       value={isVatSettlement ? "VAT_SETTLEMENT" : isTaxContribution ? "TAX_CONTRIBUTION" : isPayroll ? "PAYROLL" : "STANDARD"}/>
                {!hideTypeChoice && <ExpenseTypeChoice
                    className={`app-form-wizard-step app-form-wizard-step-1${isExistingExpense ? " hidden-md-up" : ""}`}
                    selected={isRecurring ? "recurring" : isVatSettlement ? "vat" : isTaxContribution ? "tax" : isPayroll ? "payroll" : "single"}
                    onSelect={selectExpenseType}
                    onSelectCounter={() => onExpenseTypeChange ? onExpenseTypeChange("counter") : window.location.assign("/expenses/counter")}
                    disabled={!canEditExpenseType}
                    disabledTypes={!onSwitchToRecurring ? ["recurring"] : []}
                />}
                {recurrenceControl ? <div className="full hidden-md-down">{recurrenceControl}</div> : null}
            </>

            <details
                className="form-section full app-form-wizard-split-section expense-wizard-document-section expense-wizard-dates-section"
                open>
                <summary>
                    <span className="info-label-row"><span>Tipo e date</span><InfoHint compactOnly title="Tipo e date">Tipologia della spesa e date principali</InfoHint></span><small
                    className="info-hint-desktop-text">Tipologia della spesa e date principali</small>
                </summary>
                <div className="form-section-grid">

                    {isVatSettlement && (!vatSettlementCategory || !vatSettlementSupplier) ?
                        <div className="inline-form-error full app-form-wizard-step app-form-wizard-step-1">
                            Configura la categoria Saldo IVA nelle Impostazioni. Il fornitore di sistema deve essere
                            inizializzato per il workspace.
                        </div> : null}

                    {!isPayroll ? <DateField
                        className="app-form-wizard-step app-form-wizard-step-1"
                        label={orderDateLabel}
                        name="receivedDate"
                        value={orderDate}
                        onChange={(nextOrderDate) => {
                            const nextOrderMonth = monthInputFromDateInput(nextOrderDate);
                            setOrderDate(nextOrderDate);
                            if (!isVatSettlement && nextOrderMonth && (!billingPeriod || billingPeriod < nextOrderMonth)) {
                                setBillingPeriod(nextOrderMonth);
                            }
                            if (!isVatSettlement && !isExistingExpense) {
                                setDueDate(addDaysToDateInput(nextOrderDate, 7, today));
                            }
                        }}
                        required
                        hint={isVatSettlement ? "Determina il periodo nel quale la spesa viene conteggiata nell’Andamento complessivo." : undefined}
                    /> : null}
                    {!isPayroll && !isVatSettlement && recurrenceControl ? <div className="full hidden-md-up app-form-wizard-step app-form-wizard-step-1">{recurrenceControl}</div> : null}
                    {isPayroll ? <>
                        {recurrenceControl ? <div className="full hidden-md-up app-form-wizard-step app-form-wizard-step-1">{recurrenceControl}</div> : null}
                        <DateField
                            className="app-form-wizard-step app-form-wizard-step-1"
                            label="Periodo lavorato dal"
                            name="payrollPeriodStart"
                            value={payrollPeriodStart}
                            max={payrollPeriodEnd || undefined}
                            onChange={setPayrollPeriodStart}
                            required
                        />
                        <DateField
                            className="app-form-wizard-step app-form-wizard-step-1"
                            label="Periodo lavorato al"
                            name="payrollPeriodEnd"
                            value={payrollPeriodEnd}
                            min={payrollPeriodStart || undefined}
                            onChange={setPayrollPeriodEnd}
                            required
                        />
                    </> : null}
                    <DateField
                        className="app-form-wizard-step app-form-wizard-step-1 expense-due-date-field"
                        label="Data scadenza"
                        name="dueDate"
                        value={dueDate}
                        required={isVatSettlement || isPayroll}
                        onChange={setDueDate}
                    >
                        <span className="app-due-date-shortcuts" aria-label="Selezione rapida data scadenza">
                            {[0, 7, 15, 30].map(days => {
                                const value = addDaysToDateInput(isPayroll ? payrollPeriodEnd : isVatSettlement ? today : orderDate, days, today);
                                return <button
                                    type="button"
                                    key={days}
                                    disabled={isPayroll && !payrollPeriodEnd}
                                    className={dueDate === value ? "is-selected" : ""}
                                    aria-pressed={dueDate === value}
                                    onClick={() => setDueDate(value)}
                                >{days === 0 ? "Stesso g" : `+${days} gg`}</button>;
                            })}
                        </span>
                    </DateField>

                    {isTaxContribution || isPayroll ? <MonthField
                        className="app-form-wizard-step app-form-wizard-step-1"
                        label={isPayroll ? "Periodo contabile" : "Periodo di competenza"}
                        name="billingPeriod"
                        value={billingPeriod}
                        onChange={setBillingPeriod}
                        required
                        hint={isVatSettlement ? "Determina il periodo nel quale la spesa viene conteggiata nell’Andamento complessivo." : undefined}
                    /> : null}

                    {isVatSettlement ? <MonthField
                        className="app-form-wizard-step app-form-wizard-step-1"
                        label="Periodo contabile"
                        name="billingPeriod"
                        value={billingPeriod}
                        onChange={(value) => {
                            setBillingPeriod(value);
                            const lastDay = lastDayOfMonthInput(value);
                            if (lastDay) {
                                setDueDate(lastDay);
                            }
                        }}
                        required
                        // hint="La scadenza viene impostata all’ultimo giorno del mese."
                    /> : null}
                </div>
            </details>

            <details className="form-section full app-form-wizard-split-section app-form-wizard-details-section" open>
                <summary>
                    <span className="info-label-row"><span>Fornitore e dettagli</span><InfoHint compactOnly
                                                                                                title="Fornitore e dettagli">Fornitore, descrizione e categoria della spesa</InfoHint></span><small
                    className="info-hint-desktop-text">Fornitore, descrizione e categoria della spesa</small>
                </summary>
                <div className="form-section-grid">
                    {isVatSettlement ? <label className="app-form-wizard-step app-form-wizard-step-3">
                        Esercente
                        <input value={vatSettlementSupplier?.businessName ?? "Non configurato"} readOnly/>
                        <input type="hidden" name="supplierId" value={vatSettlementSupplier?.id ?? ""}/>
                        <input type="hidden" name="merchant" value={vatSettlementSupplier?.businessName ?? ""}/>
                    </label> : isPayroll ? <EmployeeAutocomplete
                        className="app-form-wizard-step app-form-wizard-step-3"
                        employees={employees}
                        value={employeeId}
                        onChange={setEmployeeId}
                    /> : isTaxContribution ? <SelectField
                        className="app-form-wizard-step app-form-wizard-step-3"
                        label="Ente beneficiario"
                        icon="🏛"
                        name="taxAuthorityId"
                        required
                        value={taxAuthorityId}
                        onChange={(value) => {
                            setTaxAuthorityId(value);
                            const authority = taxAuthorities.find(item => String(item.id) === value);
                            if (authority?.defaultExpenseCategoryId) setCategoryId(String(authority.defaultExpenseCategoryId));
                            if (!description && authority?.defaultDescription) setDescription(authority.defaultDescription);
                        }}
                        options={[{
                            value: '',
                            label: taxAuthorities.length ? 'Seleziona ente' : 'Caricamento enti…'
                        }, ...taxAuthorities.map(authority => ({value: authority.id, label: authority.name}))]}
                    /> : <SupplierAutocomplete
                        label="Esercente"
                        suppliers={suppliers.filter(supplier => !supplier.systemRole)}
                        categories={categories}
                        initialSupplierId={initialExpense?.supplierId ?? null}
                        initialMerchant={initialExpense?.merchant ?? ""}
                        onSupplierValueChange={setSupplierDisplayName}
                        onSupplierSelected={(supplier) => {
                            if (supplier.defaultExpenseCategoryId && categories.some(category => category.id === supplier.defaultExpenseCategoryId)) {
                                setCategoryId(String(supplier.defaultExpenseCategoryId));
                            }
                            if (!vatRateTouchedRef.current && !isNoVatExpense && isDeclared && supplier.defaultVatRate != null) {
                                setVatRate(current => resolveSupplierDefaultVatRate({
                                    currentVatRate: current,
                                    supplierDefaultVatRate: supplier.defaultVatRate,
                                    vatRateTouched: vatRateTouchedRef.current,
                                    isFiscal: isDeclared,
                                    supportsVat: !isNoVatExpense,
                                }));
                            }
                        }}
                    />}
                    {isVatSettlement ? <label className="app-form-wizard-step app-form-wizard-step-3">
                        Categoria
                        <input value={vatSettlementCategory?.name ?? "Non configurata"} readOnly/>
                        <input type="hidden" name="categoryId" value={vatSettlementCategory?.id ?? ""}/>
                    </label> : <SelectField
                        className="app-form-wizard-step app-form-wizard-step-3 expense-category-field"
                        label="Categoria"
                        icon="◇"
                        name="categoryId"
                        required
                        value={categoryId}
                        onChange={setCategoryId}
                        options={categories.map(c => ({
                            value: c.id,
                            label: c.icon ? `${categoryIcon(c)} ${c.name}` : c.name
                        }))}
                    />}
                    {isPayroll
                        ? <input type="hidden" name="description" value={payrollDescription}/>
                        : <DescriptionAutocomplete
                            endpoint="/api/expense-descriptions"
                            label="Prodotto/servizio"
                            placeholder="Descrizione libera della spesa"
                            initialValue={initialExpense?.description ?? ""}
                            onValueChange={setDescription}
                            required
                            className="span-2 app-form-wizard-step app-form-wizard-step-3"
                        />}
                </div>
            </details>

            <details className="form-section full app-form-wizard-split-section app-form-wizard-amount-section" open>
                <summary>
                    <span className="info-label-row"><span>Importo e IVA</span><InfoHint compactOnly
                                                                                         title="Importo e IVA">Imponibile fiscale, importo e aliquota IVA</InfoHint></span><small
                    className="info-hint-desktop-text">Imponibile fiscale, importo e aliquota IVA</small>
                </summary>
                <div className="form-section-grid">
                    <div
                        className={`amount-vat-row full app-form-wizard-step app-form-wizard-step-2${previewFiscalControls ? " amount-fiscal-layout" : ""}`}>
                        <div
                            className={`expense-wizard-amount-entry${previewFiscalControls ? " amount-fiscal-entry" : ""}`}>
                            {previewFiscalControls &&
                                <input type="hidden" name="isDeclared" value={String(isDeclared)}/>}
                            {!isNoVatExpense && !previewFiscalControls ?
                                <div className="switch-toggle-field expense-fiscal-desktop-control">
                                    <div className="switch-toggle-field-label app-form-field-label">
                                        <span className="app-form-field-icon">⇆</span>
                                        <span>Fiscale</span>
                                    </div>
                                    <label className="switch">
                                        <input
                                            type="checkbox"
                                            name="isDeclared"
                                            value="true"
                                            checked={isDeclared}
                                            onChange={(event) => updateDeclared(event.currentTarget.checked)}
                                        />
                                        <span className="slider"/>
                                        <span className="text-muted">{isDeclared ? 'Fiscale' : 'Non fiscale'}</span>
                                    </label>
                                </div> : null}
                            {!isNoVatExpense && !previewFiscalControls ?
                                <label
                                    className="app-form-wizard-mobile-switch switch-toggle-field expense-fiscal-mobile-control">
                                    <div className="app-form-field-label">
                                        <span className="app-form-field-icon" aria-hidden="true">⇆</span>
                                        <span>Fiscale</span>
                                    </div>
                                    <span className="switch">
                                    <input
                                        type="checkbox"
                                        checked={isDeclared}
                                        onChange={(event) => updateDeclared(event.currentTarget.checked)}
                                    />
                                    <span className="slider"/>
                                </span>
                                    {/*<span className="text-muted">{isDeclared ? 'Detrazione' : 'Non fiscale'}</span>*/}
                                </label> : null}
                            <div
                                className={`expense-amount-control${previewFiscalControls ? " amount-fiscal-control" : ""}`}>

                                <label className="expense-wizard-amount-field">
                                    <div className="app-form-field-label switch-toggle-field-label">
                                        <span className="app-form-field-icon">€</span>
                                        <span>{isVatSettlement ? "Importo IVA" : isTaxContribution ? "Importo versamento" : isPayroll ? "Importo netto cedolino" : "Costo IVA inclusa"}</span>
                                    </div>
                                    <div className="amount-input-row">
                                        <MoneyInput
                                            inputRef={amountRef}
                                            required
                                            value={isPayroll ? payrollNetAmount : amount}
                                            onValueChange={isPayroll ? setPayrollNetAmount : handleAmountChange}
                                            onClear={() => resetCurrencyInput(amountKeyStateRef.current)}
                                            suppressSoftKeyboard={!isPayroll}
                                        />
                                        {!isNoVatExpense ? <div className="expense-amount-vat-excluded amount-input-net" aria-live="polite">
                                            <div className="text-muted net-label hidden-sm-down">Netto:</div>
                                            <strong>{formatEuro(netAmount)}</strong>
                                        </div> : null}
                                    </div>
                                    <input type="hidden" name="amount" value={normalizedAmount}/>
                                    {isPayroll ?
                                        <input type="hidden" name="payrollNetAmount"
                                               value={normalizedPayrollNetAmount}/> : null}

                                </label>
                                {previewFiscalControls &&
                                    <AmountFiscalOptions disabled={isSubmitting} fiscal={isDeclared} vatRate={vatRate}
                                                         onFiscalChange={value => {
                                                             updateDeclared(value);
                                                             focusAmount();
                                                         }} onVatChange={value => {
                                        vatRateTouchedRef.current = true;
                                        setVatRate(value);
                                        focusAmount();
                                    }}/>}
                                {!isNoVatExpense && !previewFiscalControls ?
                                    <div className="app-vat-rate-buttons vat-buttons-desktop" aria-label="Aliquota IVA">
                                        {["0", "4", "10", "22"].map(rate => <button
                                            type="button"
                                            key={rate}
                                            className={vatRate === rate ? "is-selected" : ""}
                                            disabled={!isDeclared}
                                            onMouseDown={event => event.preventDefault()}
                                            onClick={() => {
                                                vatRateTouchedRef.current = true;
                                                setVatRate(rate);
                                                focusAmount();
                                            }}
                                        >{rate}%</button>)}
                                    </div> : null}
                            </div>
                        </div>
                        {(isPayroll || isTaxContribution) &&
                            <ExpenseProfitControl checked={affectsFiscalProfit} onChange={setAffectsFiscalProfit}/>}
                        {isPayroll ? <div className="form-section-grid full payroll-money-fields">
                            <FormField label="Compensi extra" icon="+"><MoneyInput name="payrollExtraCompensation"
                                                                                   value={payrollExtraCompensation}
                                                                                   onValueChange={setPayrollExtraCompensation}/></FormField>
                            <FormField label="Lordo cedolino" icon="€"><MoneyInput name="payrollGrossAmount"
                                                                                   value={payrollGrossAmount}
                                                                                   onValueChange={setPayrollGrossAmount}/></FormField>
                            <FormField label="Costo complessivo aziendale" icon="€"><MoneyInput
                                name="payrollEmployerCost" value={payrollEmployerCost}
                                onValueChange={setPayrollEmployerCost}/></FormField>
                            <div className="field-note">
                                <span className="info-label-row"><span>Totale da corrispondere</span><InfoHint
                                    compactOnly title="Importo dello stipendio">Netto cedolino più compensi extra. Lordo e costo aziendale sono informativi.</InfoHint></span>
                                <strong>{formatEuro(amountValue)}</strong>
                                <small className="info-hint-desktop-text">Netto cedolino più compensi extra. Lordo e
                                    costo aziendale sono informativi.</small>
                            </div>
                        </div> : null}

                        {!previewFiscalControls && mobileVatButtons}

                        {!isNoVatExpense ?
                            <input type="hidden" name="vatRate" value={isDeclared ? vatRate : "0"}/> : null}
                        {!isPayroll ? <div className="app-amount-keypad full" aria-label="Tastiera numerica">
                            {["1", "2", "3", "4", "5", "6", "7", "8", "9", ",", "0", "backspace"].map(key => <button
                                type="button"
                                key={key}
                                aria-label={key === "backspace" ? "Cancella ultima cifra" : key}
                                onMouseDown={event => event.preventDefault()}
                                onClick={() => appendAmountKey(key)}
                            >{key === "backspace" ? <span className="btn-icon">⌫</span> : key}</button>)}
                        </div> : null}
                        {previewFiscalControls &&
                            <AmountFiscalOptions mobile disabled={isSubmitting} fiscal={isDeclared} vatRate={vatRate}
                                                 onFiscalChange={value => {
                                                     updateDeclared(value);
                                                     focusAmount();
                                                 }} onVatChange={value => {
                                vatRateTouchedRef.current = true;
                                setVatRate(value);
                                focusAmount();
                            }}/>}
                    </div>
                    <input type="hidden" name="paymentStatus" value={computedPaymentStatus}/>
                    {!isTaxContribution && !isPayroll && <input type="hidden" name="affectsFiscalProfit" value="false"/>}
                </div>
            </details>

            {!isNoVatExpense ?
                <details className="form-section full app-form-wizard-split-section app-form-wizard-fiscal-section"
                         open>
                    <summary>
                        <span className="info-label-row"><span>Contabilità</span><InfoHint compactOnly
                                                                                           title="Contabilità">Fattura e periodo contabile</InfoHint></span><small
                        className="info-hint-desktop-text">Fattura e periodo contabile</small>
                    </summary>
                    <ExpenseAccountingFields
                        isFiscal={isDeclared}
                        hasElectronicInvoice={hasElectronicInvoice}
                        invoiceStatus={accountingOnly && invoiceStatus === "INVIATA_SDI" ? "RICEVUTA" : invoiceStatus}
                        billingPeriod={billingPeriod}
                        partialAmount={partialInvoice && <PartialInvoiceField total={amountValue}
                            value={invoicedAmount} disabled={isSubmitting} preserveMissing={preserveMissingInvoice}
                            onChange={value => {
                                setInvoiceEdited(true);
                                setInvoicedAmount(value);
                            }}/>}
                        disabled={isSubmitting}
                        onInvoiceChange={(electronic, status) => {
                            setInvoiceEdited(true);
                            setHasElectronicInvoice(electronic);
                            setInvoiceStatus(status);
                        }}
                        onBillingPeriodChange={setBillingPeriod}
                    />
                </details> : <>
                    <input type="hidden" name="vatRate" value="0"/>
                    <input type="hidden" name="isDeclared" value="false"/>
                    <input type="hidden" name="hasElectronicInvoice" value="false"/>
                    <input type="hidden" name="invoiceStatus" value="NON_PREVISTA"/>
                </>}

            <details className="form-section full expense-payments-section app-form-wizard-step app-form-wizard-step-4"
                     open>
                <summary>
                    <span className="info-label-row"><span>Pagamenti</span><InfoHint compactOnly title="Pagamenti">Stato, residuo e movimenti registrati</InfoHint></span><small
                    className="info-hint-desktop-text">Stato, residuo e movimenti registrati</small>
                </summary>
                <LinkedRecordFields locked={preserveLinkedRecords}>

                    {/*<div className="field-note payment-note payment-status-note full">*/}
                    {/*    <div>*/}
                    {/*        <span className="muted">Stato &nbsp;</span>*/}
                    {/*        <strong className={computedPaymentStatusInfo.className}>*/}
                    {/*            {computedPaymentStatusInfo.icon} {computedPaymentStatusInfo.label}*/}
                    {/*        </strong>*/}
                    {/*    </div>*/}
                    {/*    <div>*/}
                    {/*        <span className="muted">Residuo &nbsp;</span>*/}
                    {/*        <strong className={residual > 0 ? "text-critical" : "text-ok"}>*/}
                    {/*            {formatEuro(residual)}*/}
                    {/*        </strong>*/}
                    {/*    </div>*/}
                    {/*</div>*/}


                    <div className="section-title">
                        {/*<h3>Pagamenti</h3>*/}
                        <p>Puoi registrare uno o più pagamenti per la stessa spesa.</p>
                    </div>
                    <section className="payments-box full">
                        <div className="section-title">

                            <div className="form-summary full">
                                <div>
                                    <span className="muted">Residuo</span>
                                    <strong
                                        className={residual > 0 ? "text-critical" : "text-ok"}>{formatEuro(residual)}</strong>
                                </div>
                                <div>
                                    <span className="muted">Stato</span>
                                    <strong
                                        className={computedPaymentStatusInfo.className}>{computedPaymentStatusInfo.label}</strong>
                                </div>
                                <button
                                    type="button"
                                    className="btn btn-lg btn-default"
                                    onClick={addPaymentRow}
                                    disabled={!canAddPayment}
                                >
                                    <span className="btn-icon" aria-hidden="true">€</span> Aggiungi pagamento
                                </button>
                            </div>
                        </div>
                        {payments.map((payment, index) => {
                            const isOpen = openPaymentKey === payment.key;
                            const cashBankLocked = !preserveLinkedRecords && isCashChannel(methodName(payment.paymentMethodId)) && cashBankIdValue;
                            const paymentMethod = paymentMethods.find(method => String(method.id) === payment.paymentMethodId);
                            const paymentBank = banks.find(bank => String(bank.id) === payment.bankId);

                            if (!isOpen) {
                                return (
                                    <div className="payment-row payment-summary-row" key={payment.key}>
                                        {renderPaymentHiddenInputs(payment)}
                                        <div className="payment-summary-primary">
                                            <span className="payment-summary-kicker">Pagamento effettuato</span>
                                            <strong
                                                className="payment-summary-amount">{formatEuro(Number(payment.amount || 0))}</strong>
                                        </div>
                                        <div className="payment-summary-date">
                                            <span>{isPayroll ? "Data accredito" : "Data pagamento"}</span>
                                            <strong>{payment.paymentDate ? formatDateInputLabel(payment.paymentDate) : "Data non impostata"}</strong>
                                        </div>
                                        <div className="payment-summary-meta">
                                            <div>
                                                <span>Metodo</span>
                                                <strong>{paymentMethod?.icon ?? "•"} {paymentMethod?.name ?? "Non impostato"}</strong>
                                            </div>
                                            <div>
                                                <span>Banca</span>
                                                <strong>{paymentBank?.icon ?? "•"} {paymentBank?.name ?? "Non impostata"}</strong>
                                            </div>
                                        </div>
                                        <div className="payment-row-actions">
                                            <button
                                                type="button"
                                                className="btn btn-lg btn-default"
                                                onClick={() => setOpenPaymentKey(payment.key)}
                                            >
                                                <span className="btn-icon">✎</span> Modifica
                                            </button>
                                            <button
                                                type="button"
                                                className="btn btn-lg btn-danger remove-row"
                                                onClick={() => removePaymentRow(index)}
                                                disabled={isSubmitting}
                                            >
                                                <span className="btn-icon">🗑️</span> Elimina
                                            </button>
                                        </div>
                                    </div>
                                );
                            }

                            return (
                                <div
                                    className="payment-row"
                                    key={payment.key}
                                    ref={openPaymentKey === payment.key ? openPaymentRef : null}
                                >
                                    <input type="hidden" name="paymentId[]" value={payment.id ?? ""}/>
                                    <DateField
                                        className="payment-date-field"
                                        label={isPayroll ? "Data accredito" : "Data pagamento"}
                                        name="paymentDate[]"
                                        value={payment.paymentDate}
                                        onChange={(value) => updatePayment(index, {paymentDate: value})}
                                    />
                                    <label className="payment-amount-field">
                                        <div className="switch-toggle-field-label app-form-field-label">
                                            <span className="app-form-field-icon">€</span>
                                            <span>Importo pagamento</span>
                                        </div>

                                        <MoneyInput
                                            value={payment.amount}
                                            onValueChange={(value) =>
                                                updatePayment(index, {
                                                    amount: value.replace(",", "."),
                                                    amountTouched: true,
                                                })
                                            }
                                        />
                                        <input type="hidden" name="paymentAmount[]" value={payment.amount}/>
                                        <span className="payment-amount-shortcuts"
                                              aria-label="Impostazione rapida importo pagamento">
                                            {[25, 50, 75, 100].map(percentage => {
                                                const suggestedAmount = paymentAvailableAmount(index) * percentage / 100;
                                                const selected = suggestedAmount > 0
                                                    && Math.abs(Number(payment.amount || 0) - suggestedAmount) < 0.005;
                                                return <button
                                                    type="button"
                                                    key={percentage}
                                                    className={selected ? "is-selected" : ""}
                                                    aria-pressed={selected}
                                                    onClick={() => setPaymentPercentage(index, percentage)}
                                                >
                                                    {percentage}%
                                                </button>;
                                            })}
                                        </span>
                                    </label>
                                    <div className="payment-select-field">
                                        <span className="payment-select-label"><i aria-hidden="true">▣</i> Canale pagamento</span>
                                        <div className="payment-select-control">
                                            <select
                                                name="paymentMethodId[]"
                                                value={payment.paymentMethodId}
                                                onChange={(event) => updatePayment(index, {paymentMethodId: event.currentTarget.value})}
                                            >
                                                <option value="">Seleziona metodo</option>
                                                {availablePaymentMethods.map(method =>
                                                    <option key={method.id}
                                                            value={method.id}>{method.icon ?? "  •  "} {method.name}</option>)}
                                            </select>
                                            <span className="payment-select-caret" aria-hidden="true">⌄</span>
                                        </div>
                                    </div>
                                    <div className="payment-select-field">
                                        <span className="payment-select-label"><i aria-hidden="true">▥</i> Banca pagamento</span>
                                        {cashBankLocked ?
                                            <input type="hidden" name="paymentBankId[]"
                                                   value={cashBankIdValue}/> : null}
                                        <div className="payment-select-control">
                                            <select
                                                name={cashBankLocked ? undefined : "paymentBankId[]"}
                                                value={cashBankLocked ? cashBankIdValue : payment.bankId}
                                                disabled={Boolean(cashBankLocked)}
                                                onChange={(event) => updatePayment(index, {bankId: event.currentTarget.value})}
                                            >
                                                <option value="">-</option>
                                                {banks.map((bank) => (
                                                    <option key={bank.id} value={bank.id}>
                                                        {bank.icon ?? "  •  "} {bank.name}
                                                    </option>
                                                ))}
                                            </select>
                                            <span className="payment-select-caret" aria-hidden="true">⌄</span>
                                        </div>
                                    </div>
                                    <div className="payment-edit-actions">
                                        <button
                                            type="button"
                                            className="btn btn-lg btn-danger remove-row"
                                            onClick={() => removePaymentRow(index)}
                                            disabled={isSubmitting}
                                        >
                                            <span
                                                className="btn-icon">🗑️</span> {onDeletePayment && payment.id ? "Elimina" : "Rimuovi"}
                                        </button>
                                        <button
                                            type="button"
                                            className="btn btn-lg btn-primary payment-collapse-action"
                                            disabled={!isPaymentComplete(normalizePaymentRow(payment))}
                                            onClick={() => setOpenPaymentKey(null)}
                                        >
                                            &nbsp;&nbsp;<span className="btn-icon">✓</span> Ok&nbsp;&nbsp;
                                        </button>
                                        {/*<button*/}
                                        {/*    type="button"*/}
                                        {/*    className="btn btn-lg btn-default"*/}
                                        {/*    onClick={() => payment.id ? setOpenPaymentKey(null) : removePaymentRow(index)}*/}
                                        {/*>*/}
                                        {/*    × Annulla*/}
                                        {/*</button>*/}
                                    </div>
                                </div>
                            );
                        })}

                        {!canAddPayment && (
                            <div className="flex">
                                <p className="inline-warning">
                                    Per aggiungere un altro pagamento, completa prima l’ultima riga.
                                </p>
                            </div>
                        )}
                    </section>
                </LinkedRecordFields>
            </details>

            <section className="expense-review-step record-review-step full app-form-wizard-step app-form-wizard-step-6"
                     aria-label="Riepilogo spesa">
                <div className="record-review-heading">
                    <div>
                        <span className="record-review-kicker">{mobileConversion ? "Conversione in" : "Controlla prima di salvare"}</span>
                        <h3>{mobileConversion?.target ?? "Riepilogo della spesa"}</h3>
                    </div>
                    <strong>{formatEuro(amountValue)}</strong>
                </div>
                {isPayroll ? <div className="record-review-grid payroll-review-grid">
                    <div className="record-review-item">
                        <i aria-hidden="true">◷</i><span>Scadenza<strong>{dueDate ? formatDateInputLabel(dueDate) : "Non indicata"}</strong></span>
                    </div>
                    <div className="record-review-item">
                        <i aria-hidden="true">♙</i><span>Dipendente<strong>{currentSupplierName}</strong></span>
                    </div>
                    <div className="record-review-item">
                        <i aria-hidden="true">▦</i><span>Periodo lavorato<strong>{payrollPeriodStart && payrollPeriodEnd ? `${formatDateInputLabel(payrollPeriodStart)} – ${formatDateInputLabel(payrollPeriodEnd)}` : "Non indicato"}</strong></span>
                    </div>
                    <div className="record-review-item">
                        <i aria-hidden="true">▦</i><span>Periodo contabile<strong>{billingPeriod || "Non indicato"}</strong></span>
                    </div>
                    <div className="record-review-item">
                        <i aria-hidden="true">€</i><span>Netto cedolino<strong>{formatEuro(Number(normalizedPayrollNetAmount || 0))}</strong></span>
                    </div>
                    <div className="record-review-item">
                        <i aria-hidden="true">＋</i><span>Compensi extra<strong>{formatEuro(Number(normalizedPayrollExtraCompensation || 0))}</strong></span>
                    </div>
                    <div className="record-review-item">
                        <i aria-hidden="true">€</i><span>Lordo cedolino<strong>{payrollGrossAmount ? formatEuro(Number(payrollGrossAmount.replace(",", "."))) : "Non indicato"}</strong></span>
                    </div>
                    <div className="record-review-item">
                        <i aria-hidden="true">€</i><span>Costo aziendale<strong>{payrollEmployerCost ? formatEuro(Number(payrollEmployerCost.replace(",", "."))) : "Non indicato"}</strong></span>
                    </div>
                    <div className="record-review-item wide">
                        <i aria-hidden="true">≡</i><span>Descrizione<strong>{effectiveDescription || "Non indicata"}</strong></span>
                    </div>
                    <div className="record-review-item">
                        <i aria-hidden="true">€</i><span>Pagamenti<strong>{payments.length ? `${payments.length} · ${formatEuro(paidAmountValue)}` : "Nessun pagamento"}</strong></span>
                    </div>
                    <div className="record-review-item">
                        <i aria-hidden="true">=</i><span>Residuo<strong
                        className={residual > 0 ? "text-critical" : "text-ok"}>{formatEuro(residual)}</strong></span>
                    </div>
                </div> : <div className="record-review-grid">
                    <div className="record-review-item">
                        <i aria-hidden="true">◷</i><span>{orderDateLabel}<strong>{formatDateInputLabel(orderDate)}</strong></span>
                    </div>
                    <div className="record-review-item">
                        <i aria-hidden="true">◷</i><span>Scadenza<strong>{dueDate ? formatDateInputLabel(dueDate) : "Non indicata"}</strong></span>
                    </div>
                    <div className="record-review-item wide">
                        <i aria-hidden="true">◎</i><span>Fornitore<strong>{currentSupplierName}</strong></span></div>
                    <div className="record-review-item wide">
                        <i aria-hidden="true">≡</i><span>Descrizione<strong>{effectiveDescription || "Non indicata"}</strong></span>
                    </div>
                    <div className="record-review-item wide">
                        <i aria-hidden="true">◇</i><span>Categoria<strong>{selectedCategory ? `${selectedCategory.icon ? `${categoryIcon(selectedCategory)} ` : ""}${selectedCategory.name}` : "Non indicata"}</strong></span>
                    </div>
                    <div className="record-review-item">
                        <i aria-hidden="true">▦</i><span>Periodo contabile<strong>{billingPeriod || "Non indicato"}</strong></span>
                    </div>
                    <div className="record-review-item">
                        <i aria-hidden="true">%</i><span>Fiscale / IVA<strong>{isPayroll || isTaxContribution ? `${affectsFiscalProfit ? "Incide" : "Non incide"} · IVA non applicabile` : isDeclared ? `Sì · ${vatRate}%` : "No · 0%"}</strong></span>
                    </div>
                    <div className="record-review-item wide">
                        <i aria-hidden="true">▤</i><span>Fattura<strong>{!isDeclared || invoiceStatus === "NON_PREVISTA" ? "Non prevista" : `${hasElectronicInvoice ? "Elettronica" : "PDF"} · ${currentInvoiceStatusLabel}`}</strong></span>
                    </div>
                    {invoiced !== null && <>
                        <div className="record-review-item"><i aria-hidden="true">▤</i><span>Fatturato<strong>{formatEuro(invoiced)}</strong></span></div>
                        <div className="record-review-item"><i aria-hidden="true">€</i><span>Da fatturare<strong>{formatEuro(remainingToInvoice(amountValue, invoiced))}</strong></span></div>
                    </>}
                    <div className="record-review-item">
                        <i aria-hidden="true">€</i><span>Pagamenti<strong>{payments.length ? `${payments.length} · ${formatEuro(paidAmountValue)}` : "Nessun pagamento"}</strong></span>
                    </div>
                    <div className="record-review-item">
                        <i aria-hidden="true">=</i><span>Residuo<strong
                        className={residual > 0 ? "text-critical" : "text-ok"}>{formatEuro(residual)}</strong></span>
                    </div>
                </div>}
                {mobileConversion ? <div className="record-review-grid">
                    <div className="record-review-item wide">
                        <i aria-hidden="true">ⓘ</i>
                        <span>Effetti della conversione<strong>
                            I campi specifici del tipo precedente verranno rimossi. Pagamenti e allegati resteranno collegati.
                            {mobileConversion.generated && " La ricorrenza e le prossime occorrenze resteranno invariate."}
                        </strong></span>
                    </div>
                </div> : <button className="btn btn-lg btn-default expense-review-attachments-button" type="button"
                        onClick={() => goToMobileStep(7)}>
                    <span className="btn-icon btn-icon-add">＋</span>
                    <span><strong>Allegati</strong><small>{attachmentCount ? `${attachmentCount} allegati selezionati` : "Aggiungi allegati opzionali"}</small></span>
                    <span className="btn-icon" aria-hidden="true">→</span>
                </button>}
                <label className="card full expense-review-notes expense-review-notes-mobile">
                    Note
                    <textarea
                        name="notes"
                        rows={3}
                        placeholder="Note interne opzionali"
                        value={notes}
                        onChange={event => setNotes(event.currentTarget.value)}
                    />
                </label>
            </section>

            <details ref={attachmentsSectionRef}
                     className="form-section full expense-attachments-section app-form-wizard-step app-form-wizard-step-7"
                     open={mobileStep === 7}>
                <summary>
                    <span className="info-label-row"><span>Allegati</span><InfoHint compactOnly title="Allegati">File, XML e P7M</InfoHint></span><small
                    className="info-hint-desktop-text">File, XML e P7M</small>
                </summary>
                <LinkedRecordFields locked={preserveLinkedRecords}>

                    <FileDropField name="attachments" inputRef={attachmentsInputRef} files={selectedAttachments}
                        retained={retainedAttachmentCount} disabled={isSubmitting || preserveLinkedRecords}
                        onSelect={added => {
                            setSelectedAttachments(current => [...current, ...added]);
                            setSelectedAttachmentTypes(current => [...current, ...added.map(() => "DOCUMENT" as const)]);
                        }}/>

                    {(initialExpense?.attachments ?? []).filter(attachment => !removedAttachmentIds.includes(attachment.id)).map(attachment => {
                        const currentType = existingAttachmentTypes[attachment.id] ?? "DOCUMENT";
                        return <div className="card attachment-type-item" key={`existing-attachment-${attachment.id}`}>
                            <input type="hidden" name="existingAttachmentIds" value={attachment.id}/>
                            <input type="hidden" name="existingAttachmentTypes" value={currentType}/>
                            <div className="attachment-type-item-heading">
                                <span
                                    aria-hidden="true">📎</span><strong>{attachment.originalName}</strong><small>{attachment.sizeBytes ? `${Math.round(attachment.sizeBytes / 1024)} KB` : "Allegato salvato"}</small>
                            </div>
                            <div className="btn-group attachment-type-selector" role="group"
                                 aria-label={`Tipo di ${attachment.originalName}`}>
                                {attachmentTypeOptions.map(option =>
                                    <button className={currentType === option.value ? "is-selected" : ""} type="button"
                                            key={option.value} onClick={() => setExistingAttachmentTypes(current => ({
                                        ...current,
                                        [attachment.id]: option.value
                                    }))}><span className="btn-icon"
                                               aria-hidden="true">{option.icon}</span>{option.label}</button>)}
                            </div>
                            <button className="btn btn-lg btn-danger attachment-remove-button" type="button"
                                    onClick={() => removeExistingAttachment(attachment.id)}><span
                                className="btn-icon">🗑</span> Elimina
                            </button>
                        </div>;
                    })}

                    {selectedAttachments.map((file, index) => {
                        const currentType = selectedAttachmentTypes[index] ?? "DOCUMENT";
                        return <div className="card attachment-type-item" key={`${file.name}-${file.size}-${index}`}>
                            <input type="hidden" name="attachmentTypes" value={currentType}/>
                            <div className="attachment-type-item-heading">
                                <span
                                    aria-hidden="true">＋</span><strong>{file.name}</strong><small>{Math.max(1, Math.round(file.size / 1024))} KB</small>
                            </div>
                            <div className="btn-group attachment-type-selector" role="group"
                                 aria-label={`Tipo di ${file.name}`}>
                                {attachmentTypeOptions.map(option =>
                                    <button className={currentType === option.value ? "is-selected" : ""} type="button"
                                            key={option.value}
                                            onClick={() => setSelectedAttachmentTypes(current => current.map((value, itemIndex) => itemIndex === index ? option.value : value))}>
                                        <span className="btn-icon" aria-hidden="true">{option.icon}</span>{option.label}
                                    </button>)}
                            </div>
                            <button className="btn btn-lg btn-danger attachment-remove-button" type="button"
                                    onClick={() => removeSelectedAttachment(index)}><span
                                className="btn-icon">🗑</span> Elimina
                            </button>
                        </div>;
                    })}

                    {attachmentError && (
                        <p className="inline-warning full">{attachmentError}</p>
                    )}
                    <label className="card full expense-attachments-notes-desktop">
                        Note
                        <textarea
                            name="notes"
                            rows={3}
                            placeholder="Note interne opzionali"
                            value={notes}
                            onChange={event => setNotes(event.currentTarget.value)}
                        />
                    </label>
                </LinkedRecordFields>
            </details>

            {!hideMobileActions ? <MobileFormStickyActions
                currentStep={accountingOnly || isPaymentOnlyMode ? 1 : mobileStep + (onBackToType ? mobileStepOffset : 0)}
                submitStep={accountingOnly || isPaymentOnlyMode ? 1 : 6 + (onBackToType ? mobileStepOffset : 0)}
                onBack={() => {if (!mobileConversion?.busy) previousMobileStep();}}
                onNext={nextMobileStep}
                onCancel={onCancel}
                cancelHref={cancelHref ?? "/expenses"}
                backLabel={mobileStep === 7 ? "Riepilogo" : "Indietro"}
                submitLabel={isPaymentOnlyMode ? "Salva pagamento" : mobileConversion ? "Salva" : submitLabel}
                isSubmitting={isSubmitting || mobileConversion?.busy}
                nextDisabled={(mobileStep === 2 && (!Number.isFinite(amountValue) || amountValue <= 0)) ||
                    (mobileStep === 5 && partialInvoice && invoiced === null)}
                submitDisabled={Boolean(attachmentError)}
                error={submitError}
            /> : null}

            <div className="actions-row full form-actions-row form-sticky-actions">
                {submitError ? <p className="inline-warning full" role="alert">{submitError}</p> : null}
                <button className="btn btn-lg btn-primary" type="submit" disabled={isSubmitting}>
                    <span className="btn-icon">✓</span> {isSubmitting ? "Salvataggio..." : submitLabel}
                </button>
                {onCancel ? (
                    <button className="btn btn-lg btn-default" type="button" onClick={onCancel}><span
                        className="btn-icon">×</span> Annulla</button>
                ) : (
                    <Link data-page-transition="backward" className="btn btn-lg btn-default"
                          href={cancelHref ?? "/expenses"}><span
                        className="btn-icon">×</span> Annulla</Link>
                )}
            </div>
        </form>
    );
}
