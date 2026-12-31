"use client";

import {useTranslations, useLocale} from 'next-intl';
import ProformaEditor from './ProformaEditor';
import {ProformaReviewItems} from './ProformaSummary';
import {fiscalDocument, newLine, summarizeProforma, type Proforma} from '@/lib/proforma';
import AmountFiscalOptions from '@/components/AmountFiscalOptions';
import {InvoiceStatusButtons} from '@/components/InvoiceControls';
import Link from 'next/link';
import InfoHint from '@/components/InfoHint';
import LinkedRecordFields from '@/components/LinkedRecordFields';

import {type FormEvent, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore} from "react";
import CustomerAutocomplete from '@/components/CustomerAutocomplete';
import {CurrencyInput} from "@/components/CurrencyInput";
import {applyCurrencyInputKeyWithState, formatCurrencyInput, resetCurrencyInput} from "@/lib/currency-input";
import {DateField, FormField, MonthField, SelectField} from "@/components/FormControls";
import DescriptionAutocomplete from "@/components/DescriptionAutocomplete";
import MobileFormStickyActions from "@/components/MobileFormStickyActions";
import IncomeTypeChoice from "@/components/IncomeTypeChoice";
import {incomeCreditState} from '@/lib/income-status';
import {useCompanyTimeZone} from '@/components/CompanyTimeZoneProvider';
import {dateInputInTimeZone, monthInputInTimeZone} from '@/lib/company-time';
import AttachmentFormSection, {type FormAttachment} from '@/components/AttachmentFormSection';
import {formatCompactDate} from '@/lib/date-format';
import {resolveCustomerSalesChannelId} from '@/lib/customer-defaults';

type InitialIncome = {
    proforma?: unknown;
    proformaVat?: string;
    id?: number;
    customerId?: number | null;
    salesChannelId?: number;
    orderDate?: string | Date | null;
    dueDate?: string | Date | null;
    description?: string | null;
    amount?: string | number | { toString(): string } | null;
    paymentMethodId?: number | null;
    creditBankId?: number | null;
    creditDate?: string | Date | null;
    isCredited?: boolean;
    credits?: InitialCredit[];
    billingMonth?: number | null;
    billingYear?: number | null;
    isFiscal?: boolean;
    invoiceStatus?: string | null;
    vatRate?: string | number | { toString(): string } | null;
    notes?: string | null;
    attachments?: FormAttachment[];
};

type InitialCredit = {
    id?: number;
    creditDate?: string | Date | null;
    paymentMethodId?: number | null;
    bankId?: number | null;
    amount?: string | number | { toString(): string } | null;
};

type CreditRow = {
    key: number;
    id?: number;
    creditDate: string;
    paymentMethodId: string;
    bankId: string;
    amount: string;
};

type Option = { id: number; name: string; icon?: string | null; isFallback?: boolean | null; isPrimary?: boolean };
type PaymentMethodOption = Option & { kind?: string; isIncomeDefault?: boolean };
type IncomeEntityOption = {
    id: number;
    code: string;
    name: string;
    icon?: string | null;
    isDefault?: boolean;
    isFallback?: boolean
};
type CustomerOption = { id: number; businessName: string; alias?: string | null; systemRole?: string | null; defaultSalesChannelId?: number | null };

type Props = {
    initialIncome?: InitialIncome;
    action?: string;
    title?: string;
    submitLabel?: string;
    onCancel?: () => void;
    onSubmitData?: (data: FormData) => void;
    preserveLinkedRecords?: boolean;
    hideMobileActions?: boolean;
    cancelHref?: string;
    banks: Option[];
    paymentMethods: PaymentMethodOption[];
    salesChannels: IncomeEntityOption[];
    customers: CustomerOption[];
    mobileStepOffset?: number;
    onBackToType?: () => void;
    onSwitchToRecurring?: () => void;
    accountingOnly?: boolean;
    initialMobileStep?: number;
    openNewCredit?: boolean;
    focusAttachments?: boolean;
};

const vatRates = ["0", "4", "10", "22"];

function toDateInput(value?: string | Date | null) {
    if (!value) return "";
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return date.toISOString().slice(0, 10);
}

function addDaysToDateInput(value: string, days: number, fallbackToday: string) {
    const [year, month, day] = value.split("-").map(Number);
    const base = year && month && day
        ? new Date(Date.UTC(year, month - 1, day))
        : new Date(`${fallbackToday}T00:00:00Z`);
    base.setUTCDate(base.getUTCDate() + days);
    return base.toISOString().slice(0, 10);
}

function toMonthInput(income: InitialIncome | undefined, currentMonth: string) {
    if (income?.billingMonth && income?.billingYear) {
        return `${income.billingYear}-${String(income.billingMonth).padStart(2, "0")}`;
    }
    return currentMonth;
}

function normalizeMoney(value: unknown) {
    if (value === null || value === undefined) return "";
    return String(value).replace(",", ".");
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

function findOptionId(options: Option[], id?: number | null) {
    if (id && options.some(option => option.id === id)) return String(id);
    return "";
}

function isCashMethod(method?: Option) {
    return method?.name.trim().toLowerCase() === "cash";
}

function isCreditComplete(credit: CreditRow) {
    return Boolean(credit.creditDate && credit.paymentMethodId && credit.bankId && Number(credit.amount || 0) > 0);
}

const wizardQuery = "(max-width: 900px)";

function subscribeToWizardLayout(update: () => void) {
    const media = window.matchMedia(wizardQuery);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
}

function isMobileWizard() {
    return window.matchMedia(wizardQuery).matches;
}

export default function IncomeForm({
                                       initialIncome,
                                       action = "/api/incomes",
                                       title: providedTitle,
                                       submitLabel: providedSubmitLabel,
                                       onCancel,
                                       onSubmitData,
                                       preserveLinkedRecords = false,
                                       hideMobileActions = false,
                                       cancelHref,
                                       banks,
                                       paymentMethods,
                                       salesChannels,
                                       customers,
                                       onSwitchToRecurring,
                                       mobileStepOffset = 0,
                                       onBackToType,
                                       accountingOnly = false,
                                        initialMobileStep = 1,
                                       openNewCredit = false,
                                       focusAttachments = false,
                                   }: Props) {
    const tr = useTranslations('records');
    const title = providedTitle ?? tr('newIncome');
    const submitLabel = providedSubmitLabel ?? tr('saveIncome');
    const locale = useLocale();
    function formatEuro(value: number) {
        return new Intl.NumberFormat(locale, {style: "currency", currency: "EUR"}).format(value || 0);
    }
    function formatDateInputLabel(value: string) {
        return formatCompactDate(value, locale);
    }
    function formatCreditDateLabel(value: string) {
        return formatCompactDate(value, locale);
    }
    const timeZone = useCompanyTimeZone();
    const today = dateInputInTimeZone(timeZone);
    const currentMonth = monthInputInTimeZone(timeZone);
    const cashBank = banks.find(bank => bank.isFallback) ?? banks.find(bank => bank.name.trim().toLowerCase() === "cassa");
    const primaryBank = banks.find(bank => bank.isPrimary);
    const defaultBank = primaryBank ?? banks.find(bank => !bank.isFallback) ?? banks[0];
    const defaultPaymentMethod = paymentMethods.find(method => method.isIncomeDefault) ?? paymentMethods[0];
    const initialPaymentMethodId = findOptionId(paymentMethods, initialIncome?.paymentMethodId) || (defaultPaymentMethod ? String(defaultPaymentMethod.id) : "");
    const initialCreditBankId = findOptionId(banks, initialIncome?.creditBankId) || (defaultBank ? String(defaultBank.id) : "");
    const initialCustomer = customers.find(customer => customer.id === initialIncome?.customerId);
    const initialSalesChannelId = initialIncome?.salesChannelId
        ? String(initialIncome.salesChannelId)
        : String(resolveCustomerSalesChannelId(salesChannels, initialCustomer?.defaultSalesChannelId) ?? "");
    const [proforma, setProforma] = useState(Boolean(initialIncome?.proforma));
    const [documentData, setDocumentData] = useState<Proforma>(() => {
        const saved = summarizeProforma(initialIncome?.proforma)?.data;
        if (!saved) return {included: false, lines: [newLine()], payments: []};
        return {...saved, lines: saved.lines.map(line => ({
            ...line, quantity: line.quantity.replace(".", ","), price: line.price.replace(".", ",")
        }))};
    });
    const [proformaFiscal, setProformaFiscal] = useState(initialIncome?.isFiscal ?? true);
    const [validationRequest, setValidationRequest] = useState(0);
    const summary = useMemo(() => proforma ? summarizeProforma(fiscalDocument(documentData, proformaFiscal)) : null,
        [proforma, documentData, proformaFiscal]);
    const [amount, setAmount] = useState(normalizeMoney(initialIncome?.amount).replace(".", ","));
    const [salesChannelId, setSalesChannelId] = useState(initialSalesChannelId);
    const [orderDate, setOrderDate] = useState(toDateInput(initialIncome?.orderDate) || today);
    const [dueDate, setDueDate] = useState(toDateInput(initialIncome?.dueDate) || toDateInput(initialIncome?.orderDate) || today);
    const [billingPeriod, setBillingPeriod] = useState(toMonthInput(initialIncome, currentMonth));
    const [description, setDescription] = useState(initialIncome?.description ?? "");
    const [notes, setNotes] = useState(initialIncome?.notes ?? "");
    const [customerName, setCustomerName] = useState(
        customers.find(customer => customer.id === initialIncome?.customerId)?.businessName ?? "",
    );
    const [credits, setCredits] = useState<CreditRow[]>(() => {
        if (initialIncome?.credits?.length) return initialIncome.credits.map((credit, index) => ({
            key: credit.id ?? Date.now() + index,
            id: credit.id,
            creditDate: toDateInput(credit.creditDate) || today,
            paymentMethodId: findOptionId(paymentMethods, credit.paymentMethodId) || initialPaymentMethodId,
            bankId: findOptionId(banks, credit.bankId) || initialCreditBankId,
            amount: normalizeMoney(credit.amount),
        }));
        if (initialIncome?.isCredited) return [{
            key: initialIncome.id ?? Date.now(),
            creditDate: toDateInput(initialIncome.creditDate) || today,
            paymentMethodId: initialPaymentMethodId,
            bankId: initialCreditBankId,
            amount: normalizeMoney(initialIncome.amount),
        }];
        return [];
    });
    const [openCreditKey, setOpenCreditKey] = useState<number | null>(null);
    const [simpleFiscal, setIsFiscal] = useState(initialIncome?.isFiscal ?? true);
    const isFiscal = proforma ? proformaFiscal : simpleFiscal;
    const [invoiceStatus, setInvoiceStatus] = useState(initialIncome?.invoiceStatus ?? "NON_INVIATA");
    const [vatRate, setVatRate] = useState(normalizeMoney(initialIncome?.vatRate) || "22");
    const mobileWizard = useSyncExternalStore(subscribeToWizardLayout, isMobileWizard, () => false);
    const [mobileStep, setMobileStep] = useState(() => Math.max(1, Math.min(7, initialMobileStep)));
    const [attachmentCount, setAttachmentCount] = useState(initialIncome?.attachments?.length ?? 0);
    const [attachmentError, setAttachmentError] = useState("");
    const formRef = useRef<HTMLFormElement>(null);
    const amountRef = useRef<HTMLInputElement>(null);
    const openCreditRef = useRef<HTMLDivElement | null>(null);
    const didOpenNewCredit = useRef(false);
    const amountKeyStateRef = useRef<{ separatorDigits: 0 | 1 | null }>({separatorDigits: null});
    const normalizedAmount = amount.replace(",", ".");
    const amountValue = proforma ? (summary?.gross ?? 0)/100 : Number(normalizedAmount || 0);
    const activeVatRate = isFiscal ? Number(vatRate || 0) : 0;
    const netAmount = useMemo(() => activeVatRate > 0 ? amountValue / (1 + activeVatRate / 100) : amountValue, [amountValue, activeVatRate]);

    const creditedAmount = credits.reduce((sum, credit) => sum + Number(credit.amount || 0), 0);
    const excessCredit = Boolean(summary && creditedAmount > amountValue + 0.005);
    const creditResidual = Math.max(0, amountValue - creditedAmount);
    const creditState = incomeCreditState({amount: amountValue, credits, dueDate}, new Date(), timeZone);
    const isCredited = creditState === 'ACCREDITATO';
    const creditStatusLabel = {
        ACCREDITATO: tr('received2'),
        PARZIALE: tr('partiallyReceived'),
        DA_ACCREDITARE: tr('outstanding2'),
        SCADUTO: tr('overdue')
    }[creditState];
    const canAddCredit = !isCredited && openCreditKey === null && credits.every(isCreditComplete) && creditResidual > 0.005;
    const isCreditOnlyMode = openNewCredit;
    const updateAttachmentState = useCallback((count: number, error: string) => {
        setAttachmentCount(count);
        setAttachmentError(error);
    }, []);

    function updateCredit(index: number, patch: Partial<CreditRow>) {
        setCredits(rows => rows.map((credit, rowIndex) => {
            if (rowIndex !== index) return credit;
            const next = {...credit, ...patch};
            if ("paymentMethodId" in patch) {
                const nextMethod = paymentMethods.find(method => String(method.id) === next.paymentMethodId);
                const previousMethod = paymentMethods.find(method => String(method.id) === credit.paymentMethodId);
                if (isCashMethod(nextMethod) && cashBank) next.bankId = String(cashBank.id);
                else if (isCashMethod(previousMethod) && primaryBank) next.bankId = String(primaryBank.id);
            }
            return next;
        }));
    }

    function creditAvailableAmount(index?: number) {
        const otherCredits = credits.reduce((sum, credit, rowIndex) => rowIndex === index ? sum : sum + Number(credit.amount || 0), 0);
        return Math.max(0, amountValue - otherCredits);
    }

    function addCredit() {
        if (!canAddCredit) return;
        const key = Date.now();
        const available = creditAvailableAmount();
        setCredits(rows => [...rows, {
            key,
            creditDate: today,
            paymentMethodId: initialPaymentMethodId,
            bankId: initialCreditBankId,
            amount: available > 0 ? available.toFixed(2) : "",
        }]);
        setOpenCreditKey(key);
    }

    useEffect(() => {
        if (!openNewCredit || didOpenNewCredit.current) return;
        didOpenNewCredit.current = true;
        addCredit();
    }, [openNewCredit]);

    useEffect(() => {
        if (!openCreditKey) return;
        window.requestAnimationFrame(() => {
            openCreditRef.current?.scrollIntoView({
                behavior: "smooth",
                block: "center",
            });
        });
    }, [openCreditKey]);

    function removeCredit(index: number) {
        const credit = credits[index];
        if (credit?.id && !window.confirm(tr('deleteThisIncomingPayment'))) return;
        setCredits(rows => rows.filter((_, rowIndex) => rowIndex !== index));
        if (credit?.key === openCreditKey) setOpenCreditKey(null);
    }

    function setCreditPercentage(index: number, percentage: number) {
        const value = creditAvailableAmount(index) * percentage / 100;
        updateCredit(index, {amount: value > 0 ? value.toFixed(2) : ""});
    }

    function renderCreditHiddenInputs(credit: CreditRow) {
        const method = paymentMethods.find(item => String(item.id) === credit.paymentMethodId);
        const bankId = isCashMethod(method) && cashBank ? String(cashBank.id) : credit.bankId;
        return <>
            <input type="hidden" name="creditId[]" value={credit.id ?? ""}/>
            <input type="hidden" name="creditDate[]" value={credit.creditDate}/>
            <input type="hidden" name="creditPaymentMethodId[]" value={credit.paymentMethodId}/>
            <input type="hidden" name="creditBankId[]" value={bankId}/>
            <input type="hidden" name="creditAmount[]" value={credit.amount}/>
        </>;
    }

    function toggleFiscal(nextValue: boolean) {
        setIsFiscal(nextValue);
        if (!nextValue) {
            setVatRate("0");
            setInvoiceStatus("NON_INVIATA");
        } else if (vatRate === "0") setVatRate("22");
    }

    function handleAmountChange(value: string) {
        amountRef.current?.setCustomValidity("");
        setAmount(formatCurrencyInput(value));
    }

    function appendAmountKey(key: string) {
        amountRef.current?.setCustomValidity("");
        setAmount(current => applyCurrencyInputKeyWithState(current, key, amountKeyStateRef.current));
        focusAmount();
    }

    function focusAmount() {
        window.requestAnimationFrame(() => amountRef.current?.focus({preventScroll: true}));
    }

    useEffect(() => {
        if (!proforma && mobileStep === 3 && mobileWizard) focusAmount();
    }, [mobileStep, mobileWizard, proforma]);

    function validateMobileStep() {
        if (mobileStep === 4 && excessCredit) return false;
        if (mobileStep === 3 && proforma && !summary) {
            setValidationRequest(count => count + 1);
            return false;
        }
        if (mobileStep === 3 && !proforma) {
            const amountIsValid = Number.isFinite(amountValue) && amountValue > 0;
            amountRef.current?.setCustomValidity(amountIsValid ? "" : tr('enterAnAmountGreaterThanZero'));
            if (!amountIsValid) {
                amountRef.current?.reportValidity();
                focusAmount();
                return false;
            }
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
        setMobileStep(Math.max(1, Math.min(7, step)));
        window.requestAnimationFrame(() => {
            const form = formRef.current;
            if (!form) return;
            form.scrollTop = 0;
            form.scrollIntoView({block: "start", behavior: "instant"});
        });
    }

    function nextMobileStep() {
        if (validateMobileStep()) goToMobileStep(mobileStep + 1);
    }

    function handleSubmit(event: FormEvent<HTMLFormElement>) {
        if (mobileWizard) {
            if (isCreditOnlyMode) {
                if (!credits.every(isCreditComplete)) event.preventDefault();
            } else if (accountingOnly) {
                if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(billingPeriod)) {
                    event.preventDefault();
                    event.currentTarget.querySelector<HTMLInputElement>('input[name="billingPeriod"]')?.reportValidity();
                }
            } else if (mobileStep < 6) {
                event.preventDefault();
                nextMobileStep();
            }
        }
        if (!event.defaultPrevented && proforma && !accountingOnly && (!summary || excessCredit)) {
            event.preventDefault();
            if (!summary) {
                setMobileStep(3);
                setValidationRequest(count => count + 1);
            } else {
                const section = formRef.current?.querySelector<HTMLDetailsElement>(".income-credits-section");
                if (section) section.open = true;
                if (mobileWizard) goToMobileStep(4);
                else section?.scrollIntoView({block: "center"});
            }
            return;
        }
        if (!event.defaultPrevented && onSubmitData) {
            event.preventDefault();
            onSubmitData(new FormData(event.currentTarget));
        }
    }

    const orderMode = !preserveLinkedRecords && !initialIncome?.id && <div className="pf-mode">
        <span className="app-form-field-label">{tr('orderMode')}</span>
        <div className="pf-switch trend-mode-toggle report-sliding-toggle" role="group" aria-label={tr('orderMode')}>
            {[false, true].map(value => <button key={String(value)} type="button"
                className={`btn-lg trend-mode-button${proforma === value ? ' is-active' : ''}`}
                aria-pressed={proforma === value} onClick={() => setProforma(value)}>
                {value ? tr('proForma') : tr('simple')}
            </button>)}
        </div>
    </div>;

    const displayStep = mobileStep + mobileStepOffset;
    const totalSteps = 7 + mobileStepOffset;
    const stepLabel = tr('stepOf', {v0: displayStep, v1: totalSteps});

    return (
        <form data-in-place-submit={onSubmitData ? "true" : undefined} ref={formRef} className={`form income-form app-record-form${accountingOnly ? " accounting-only" : ""} app-form-wizard income-mobile-wizard app-form-wizard-current-${mobileStep}${mobileStepOffset ? " expense-type-step-external" : ""}${mobileStepOffset && hideMobileActions ? " hidden-md-down" : ""}`} action={action} method="post" noValidate={accountingOnly} encType="multipart/form-data" onSubmit={handleSubmit}>
            {accountingOnly && <>
                <input type="hidden" name="bulkAction" value="change_accounting"/>
                <input type="hidden" name="ids" value={initialIncome?.id ?? ""}/>
                <input type="hidden" name="updateInvoiceStatus" value="true"/>
                <input type="hidden" name="updateBillingPeriod" value="true"/>
            </>}
            <div className="app-form-wizard-header full">
                <div className="app-form-wizard-heading">
                    <span>{stepLabel}</span>
                    <strong>{[tr('sale'), tr('customer'), proforma ? summary ? tr('items') + formatEuro(amountValue) : tr('proFormaItems') : tr('amount'), tr('incomingPayment'), tr('accounting'), tr('summary2'), tr('attachments')][mobileStep - 1]}</strong>
                </div>
                <InfoHint compactOnly title={tr('stepInformation')}>{[tr('mainSaleDetailsAndIncomeDates'), proforma ? tr('customerAndSalesChannelAddDescriptionsTo') : tr('customerSalesChannelAndDescription2'), proforma ? tr('enterItemsAndChooseWhetherPricesInclude') : tr('amountTaxTreatmentAndVatRate'), tr('incomingPaymentAmountsDatesMethodsAndDestination'), tr('invoiceStatusAndAccountingPeriod'), tr('reviewTheDetailsBeforeSaving'), tr('attachInvoicesDocumentsAndReceipts')][mobileStep - 1]}</InfoHint>
                <div className="app-form-wizard-progress" aria-label={stepLabel}>
                    <span style={{width: `${displayStep / totalSteps * 100}%`}}/>
                </div>
            </div>
            {/*<h2 className="full">{title}</h2>*/}

            <IncomeTypeChoice
                selected="single"
                className={`app-form-wizard-step app-form-wizard-step-1${initialIncome?.id ? " hidden-md-up" : ""}`}
                disabled={Boolean(initialIncome?.id)}
                onSelect={type => type === "recurring" && onSwitchToRecurring?.()}
            />

            {mobileWizard && mobileStep === 1 && orderMode}

            <details className="form-section full income-form-section income-document-section" open>
                <summary>
                    <span className="info-label-row"><span>{tr('document')}</span><InfoHint compactOnly title={tr('document')}>{tr('mainIncomeDetails')}</InfoHint></span><small className="info-hint-desktop-text">{tr('mainIncomeDetails')}</small>
                </summary>
                <div className="form-section-grid income-form-section-grid">
                    <DateField className="app-form-wizard-step app-form-wizard-step-1" label={tr('orderDate')} name="orderDate" value={orderDate} onChange={setOrderDate} required/>

                    <DateField className="app-form-wizard-step app-form-wizard-step-1" label={tr('dueDate2')} name="dueDate" value={dueDate} onChange={setDueDate} required>
                        <span className="app-due-date-shortcuts" aria-label={tr('quickDueDateSelection')}>
                            {[0, 7, 15, 30].map(days => {
                                const value = addDaysToDateInput(orderDate, days, today);
                                return <button type="button" key={days} className={dueDate === value ? "is-selected" : ""}
                                               aria-pressed={dueDate === value} onClick={() => setDueDate(value)}>
                                    {days === 0 ? tr('sameDay') : tr('dayOffset', {days})}
                                </button>;
                            })}
                        </span>
                    </DateField>

                    <CustomerAutocomplete wizardStepClass="app-form-wizard-step app-form-wizard-step-2"
                                          customers={customers} salesChannels={salesChannels} initialCustomerId={initialIncome?.customerId}
                                          onValueChange={setCustomerName}
                                          onCustomerSelected={customer => {
                                              if (!customer) return;
                                              setSalesChannelId(String(resolveCustomerSalesChannelId(salesChannels, customer.defaultSalesChannelId) ?? ""));
                                          }}/>

                    <SelectField className="app-form-wizard-step app-form-wizard-step-2" label={tr('salesChannel2')} icon="▣" name="salesChannelId" value={salesChannelId} onChange={setSalesChannelId} required options={salesChannels.map(option => ({
                        value: option.id,
                        label: option.name
                    }))}/>

                    {!mobileWizard && orderMode}
                    {!proforma && <DescriptionAutocomplete
                        multiline
                        endpoint="/api/income-descriptions"
                        label={tr('description')}
                        placeholder={tr('incomeDescription')}
                        initialValue={description}
                        onValueChange={setDescription}
                        className="full app-form-wizard-step app-form-wizard-step-2"
                    />}

                </div>
            </details>

            {proforma ? <details key="proforma" className="form-section full income-form-section income-amount-section app-form-wizard-step app-form-wizard-step-3" open>
                <summary>
                    <span className="info-label-row"><span>{tr('proFormaItems')}</span><InfoHint compactOnly title={tr('proFormaItems')}>{tr('enterQuantityAndUnitPriceWithUp')}</InfoHint></span>
                    <small className="info-hint-desktop-text">{tr('quantitiesPricesAndVatPerItem')}</small>
                </summary>
                <div className="form-section-grid income-form-section-grid">
                    <ProformaEditor value={documentData} onChange={setDocumentData} summary={summary} fiscal={isFiscal}
                        onFiscal={setProformaFiscal} validationRequest={validationRequest}/>
                </div>
            </details> : <details className="form-section full income-form-section income-amount-section app-form-wizard-step app-form-wizard-step-3" open>
                <summary>
                    <span className="info-label-row"><span>{tr('amountAndVat')}</span><InfoHint compactOnly title={tr('amountAndVat')}>{tr('taxTreatmentAmountAndVatRate')}</InfoHint></span><small className="info-hint-desktop-text">{tr('taxTreatmentAmountAndVatRate')}</small>
                </summary>
                <div className="form-section-grid income-form-section-grid">
                    <div className="amount-vat-row full income-amount-vat-row income-wizard-amount w100 amount-fiscal-layout">
                        <div className="income-wizard-amount-entry amount-fiscal-entry">
                            <input type="hidden" name="isFiscal" value={String(isFiscal)}/>
                            <div className="income-amount-control amount-fiscal-control">

                                <label className="income-amount-field">
                                    <div className="app-form-field-label">
                                        <span className="app-form-field-icon">€</span>
                                        <span className="app-form-label">
                                            {tr('amountIncludingVat')}
                                        </span>
                                    </div>
                                    {/*<div>Importo <span className="hidden-xs-down">IVA inclusa</span></div>*/}
                                    <div className="income-amount-row amount-input-row">
                                        <MoneyInput inputRef={amountRef} required value={amount} onValueChange={handleAmountChange}
                                                    onClear={() => resetCurrencyInput(amountKeyStateRef.current)} suppressSoftKeyboard/>
                                        <div className="income-amount-vat-excluded amount-input-net" aria-live="polite">
                                            <div className="text-muted net-label hidden-sm-down">{tr('net')}</div>
                                            <strong>{formatEuro(netAmount)}</strong>
                                </div>
                                        <input type="hidden" name="amount" value={normalizedAmount}/>
                                    </div>
                                </label>
                                <AmountFiscalOptions fiscal={isFiscal} vatRate={vatRate} onFiscalChange={value => {toggleFiscal(value); focusAmount();}} onVatChange={value => {setVatRate(value); focusAmount();}}/>
                            </div>
                        </div>

                        <input type="hidden" name="vatRate" value={isFiscal ? vatRate : "0"}/>

                        <div className="app-amount-keypad full" aria-label={tr('numberPad')}>
                            {["1", "2", "3", "4", "5", "6", "7", "8", "9", ",", "0", "backspace"].map(key =>
                                <button type="button" key={key} aria-label={key === "backspace" ? tr('deleteLastDigit') : key} onMouseDown={event => event.preventDefault()} onClick={() => appendAmountKey(key)}>{key === "backspace" ? <span className="btn-icon">⌫</span> : key}</button>)}
                        </div>
                        <AmountFiscalOptions mobile fiscal={isFiscal} vatRate={vatRate} onFiscalChange={value => {toggleFiscal(value); focusAmount();}} onVatChange={value => {setVatRate(value); focusAmount();}}/>
                    </div>
                </div>
            </details>}

            <details className="form-section full income-form-section income-payment-section income-credits-section app-form-wizard-step app-form-wizard-step-4" open>
                <summary>
                    <span className="info-label-row"><span>{tr('incomingPayments')}</span><InfoHint compactOnly title={tr('incomingPayments')}>{tr('amountsDatesAndDestinationAccounts')}</InfoHint></span><small className="info-hint-desktop-text">{tr('amountsDatesAndDestinationAccounts')}</small>
                </summary>
                <LinkedRecordFields locked={preserveLinkedRecords}>
                    <section className="payments-box income-credits-box full">
                        <div className="form-summary full">
                            <div><span className="muted">{tr('received2')}</span><strong>{formatEuro(creditedAmount)}</strong>
                            </div>
                            <div>
                                <span className="muted">{tr('remaining')}</span><strong className={creditResidual > 0 ? "text-critical" : "text-ok"}>{formatEuro(creditResidual)}</strong>
                            </div>
                            <div>
                                <span className="muted">{tr('status')}</span><strong className={isCredited ? "text-ok" : creditState === 'PARZIALE' ? "text-warning" : "text-critical"}>{creditStatusLabel}</strong>
                            </div>
                            <button type="button" className="btn btn-lg btn-default" disabled={!canAddCredit}
                                    onClick={addCredit}>
                                <span className="btn-icon" aria-hidden="true">€</span> {tr('addIncomingPayment')}
                            </button>
                        </div>

                        {excessCredit && <p className="pf-error full" role="alert">
                            {tr('incomingPaymentsExceedTheProFormaTotal')} {formatEuro(creditedAmount - amountValue)}.
                        </p>}
                        {credits.map((credit, index) => {
                            const isOpen = openCreditKey === credit.key;
                            const method = paymentMethods.find(item => String(item.id) === credit.paymentMethodId);
                            const cashSelected = !preserveLinkedRecords && isCashMethod(method);
                            const bankId = cashSelected && cashBank ? String(cashBank.id) : credit.bankId;
                            const bank = banks.find(item => String(item.id) === bankId);
                            if (!isOpen) return <div className="payment-row payment-summary-row" key={credit.key}>
                                {renderCreditHiddenInputs(credit)}
                                <div className="payment-summary-primary">
                                    <span className="payment-summary-kicker">{tr('incomingPaymentRecorded')}</span>
                                    <strong className="payment-summary-amount">{formatEuro(Number(credit.amount || 0))}</strong>
                                </div>
                                <div className="payment-summary-date">
                                    <span>{tr('dateReceived2')}</span><strong>{credit.creditDate ? formatCreditDateLabel(credit.creditDate) : tr('notSet')}</strong>
                                </div>
                                <div className="payment-summary-meta">
                                    <div>
                                        <span>{tr('method')}</span><strong>{method?.icon ?? "•"} {method?.name ?? tr('notSet2')}</strong>
                                    </div>
                                    <div>
                                        <span>{tr('bank')}</span><strong>{bank?.icon ?? "•"} {bank?.name ?? tr('notSet')}</strong>
                                    </div>
                                </div>
                                <div className="payment-row-actions">
                                    <button type="button" className="btn btn-lg btn-default" onClick={() => setOpenCreditKey(credit.key)}><span className="btn-icon">✎</span> {tr('edit')}</button>
                                    <button type="button" className="btn btn-lg btn-danger remove-row" onClick={() => removeCredit(index)}><span className="btn-icon">🗑️</span> {tr('delete')}</button>
                                </div>
                            </div>;

                            return <div className="payment-row" key={credit.key} ref={openCreditRef}>
                                <input type="hidden" name="creditId[]" value={credit.id ?? ""}/>
                                <DateField className="payment-date-field" label={tr('dateReceived2')} name="creditDate[]" value={credit.creditDate} onChange={value => updateCredit(index, {creditDate: value})} required/>
                                <label className="payment-amount-field">
                                    <span className="app-form-field-label">
                                        <span className="app-form-field-icon" aria-hidden="true">€</span>
                                        <span>{tr('amountReceived')}</span>
                                    </span>
                                    <MoneyInput required value={credit.amount} onValueChange={value => updateCredit(index, {amount: value.replace(',', '.')})}/>
                                    <input type="hidden" name="creditAmount[]" value={credit.amount}/>
                                    <span className="payment-amount-shortcuts" aria-label={tr('quickReceiptAmount')}>
                                        {[25, 50, 75, 100].map(percentage => <button type="button" key={percentage}
                                                                                     className={Math.abs(Number(credit.amount || 0) - creditAvailableAmount(index) * percentage / 100) < 0.005 ? "is-selected" : ""}
                                                                                     onClick={() => setCreditPercentage(index, percentage)}>{percentage}%</button>)}
                                    </span>
                                </label>
                                <div className="payment-select-field">
                                    <span className="payment-select-label"><i aria-hidden="true">▣</i> {tr('receivingMethod')}</span>
                                    <div className="payment-select-control">
                                        <select name="creditPaymentMethodId[]" value={credit.paymentMethodId} required onChange={event => updateCredit(index, {paymentMethodId: event.currentTarget.value})}>
                                            <option value="">{tr('selectMethod')}</option>
                                            {paymentMethods.map(item =>
                                                <option key={item.id} value={item.id}>{item.icon ?? "•"} {item.name}</option>)}
                                        </select><span className="payment-select-caret" aria-hidden="true">⌄</span>
                                    </div>
                                </div>
                                <div className="payment-select-field">
                                    <span className="payment-select-label"><i aria-hidden="true">▥</i> {tr('receivingBank')}</span>
                                    {cashSelected && cashBank ?
                                        <input type="hidden" name="creditBankId[]" value={cashBank.id}/> : null}
                                    <div className="payment-select-control">
                                        <select name={cashSelected && cashBank ? undefined : "creditBankId[]"} value={bankId} disabled={cashSelected && Boolean(cashBank)} required onChange={event => updateCredit(index, {bankId: event.currentTarget.value})}>
                                            <option value="">{tr('selectBank')}</option>
                                            {banks.map(item =>
                                                <option key={item.id} value={item.id}>{item.icon ?? "•"} {item.name}</option>)}
                                        </select><span className="payment-select-caret" aria-hidden="true">⌄</span>
                                    </div>
                                </div>
                                <div className="payment-edit-actions">
                                    <button type="button" className="btn btn-lg btn-danger remove-row" onClick={() => removeCredit(index)}><span className="btn-icon">🗑️</span> {tr('remove')}</button>
                                    <button type="button" className="btn btn-lg btn-primary payment-collapse-action" disabled={!isCreditComplete({
                                        ...credit,
                                        bankId
                                    })} onClick={() => setOpenCreditKey(null)}>&nbsp;&nbsp;<span className="btn-icon">✓</span> Ok&nbsp;&nbsp;
                                    </button>
                                </div>
                            </div>;
                        })}

                        {credits.length && !canAddCredit && creditResidual > 0.005 ?
                            <p className="inline-warning">{tr('completeTheCurrentIncomingPaymentBeforeAdding')}</p> : null}
                    </section>
                </LinkedRecordFields>
            </details>

            <details className="form-section full income-form-section income-fiscal-section app-form-wizard-step app-form-wizard-step-5" open>
                <summary>
                    <span className="info-label-row"><span>{tr('accounting')}</span><InfoHint compactOnly title={tr('accounting')}>{tr('invoiceStatusAndAccountingPeriod2')}</InfoHint></span><small className="info-hint-desktop-text">{tr('invoiceStatusAndAccountingPeriod2')}</small>
                </summary>
                <div className="form-section-grid accounting-fields-grid">
                    <MonthField className="full" label={tr('accountingPeriod')} name="billingPeriod" value={billingPeriod} onChange={setBillingPeriod} required/>
                    <FormField className="full" label={tr('invoiceStatus')} icon="▤">
                        <InvoiceStatusButtons kind="income" value={isFiscal ? invoiceStatus : ""} disabled={!isFiscal}
                            onChange={setInvoiceStatus}/>
                        <input type="hidden" name="invoiceStatus" value={isFiscal ? invoiceStatus : ""}/>
                    </FormField>
                </div>
            </details>

            <section className="expense-review-step record-review-step full app-form-wizard-step app-form-wizard-step-6" aria-label={tr('incomeSummary2')}>
                <div className="record-review-heading">
                    <div><span className="record-review-kicker">{tr('reviewBeforeSaving')}</span>
                        <h3>{tr('incomeSummary3')}</h3></div>
                    <strong>{formatEuro(amountValue)}</strong>
                </div>
                <div className="record-review-grid">
                            {summary && <ProformaReviewItems summary={summary}/>}
                            <div className="record-review-item">
                                <i aria-hidden="true">◷</i><span>{tr('orderDate')}<strong>{formatDateInputLabel(orderDate) || tr('notSpecified2')}</strong></span>
                            </div>
                            <div className="record-review-item">
                                <i aria-hidden="true">◷</i><span>{tr('dueDate')}<strong>{formatDateInputLabel(dueDate) || tr('notSpecified2')}</strong></span>
                            </div>
                            <div className="record-review-item wide">
                                <i aria-hidden="true">◎</i><span>{tr('customer')}<strong>{customerName || tr('notSpecified')}</strong></span>
                            </div>
                            {!proforma && <div className="record-review-item wide">
                                <i aria-hidden="true">≡</i><span>{tr('description')}<strong className="income-description-text">{description || tr('notSpecified2')}</strong></span>
                            </div>}
                            <div className="record-review-item wide">
                                <i aria-hidden="true">▣</i><span>{tr('salesChannel2')}<strong>{salesChannels.find(channel => String(channel.id) === salesChannelId)?.name ?? tr('notSpecified')}</strong></span>
                            </div>
                            <div className="record-review-item">
                                <i aria-hidden="true">▦</i><span>{tr('accountingPeriod')}<strong>{billingPeriod || tr('notSpecified')}</strong></span>
                            </div>
                            <div className="record-review-item">
                                <i aria-hidden="true">%</i><span>{tr('taxVat')}<strong>{isFiscal ? summary ? [...summary.byRate.keys()].map(rate => rate+"%").join(" / ") : tr('yes2', {v0: vatRate}) : tr('no0')}</strong></span>
                            </div>
                            <div className="record-review-item wide">
                                <i aria-hidden="true">▤</i><span>{tr('invoiceStatus')}<strong>{!isFiscal ? tr('notRequired') : invoiceStatus === "EMESSA" ? tr('issued') : invoiceStatus === "PARZIALE" ? tr('partiallyInvoiced3') : tr('notSent')}</strong></span>
                            </div>
                            <div className="record-review-item">
                                <i aria-hidden="true">€</i><span>{tr('incomingPayments')}<strong>{credits.length ? `${credits.length} · ${formatEuro(creditedAmount)}` : tr('noIncomingPayments')}</strong></span>
                            </div>
                            <div className="record-review-item">
                                <i aria-hidden="true">=</i><span>{tr('remaining')}<strong className={creditResidual > 0 ? "text-critical" : "text-ok"}>{formatEuro(creditResidual)}</strong></span>
                            </div>
                </div>
                <button className="btn btn-lg btn-default expense-review-attachments-button" type="button" onClick={() => goToMobileStep(7)}>
                    <span className="btn-icon btn-icon-add">＋</span><span><strong>{tr('attachments')}</strong><small>{attachmentCount ? tr('attachmentsSelected', {v0: attachmentCount}) : tr('addOptionalAttachments')}</small></span><span className="btn-icon" aria-hidden="true">→</span>
                </button>
                <label className="card full expense-review-notes expense-review-notes-mobile">
                    {tr('notes')}
                    <textarea name="notes" rows={3} value={notes} onChange={event => setNotes(event.currentTarget.value)} placeholder={tr('optionalInternalNotes')}/>
                </label>
            </section>

            <AttachmentFormSection initialAttachments={initialIncome?.attachments} onStateChange={updateAttachmentState} focusOnMount={focusAttachments} readOnly={preserveLinkedRecords}/>

            {!hideMobileActions ? <MobileFormStickyActions
                currentStep={accountingOnly || isCreditOnlyMode ? 1 : displayStep}
                submitStep={accountingOnly || isCreditOnlyMode ? 1 : 6 + mobileStepOffset}
                onBack={mobileStep === 1 && onBackToType ? onBackToType : () => goToMobileStep(mobileStep - 1)}
                onNext={nextMobileStep}
                onCancel={onCancel}
                cancelHref={cancelHref ?? "/incomes"}
                submitLabel={isCreditOnlyMode ? tr('saveIncomingPayment') : submitLabel}
                submitDisabled={Boolean(attachmentError)}
                error={attachmentError}
                backLabel={mobileStep === 7 ? tr('summary2') : tr('back')}
            /> : null}

            <div className="actions-row full form-actions-row form-sticky-actions">
                <button className="btn btn-lg btn-primary" type="submit">
                    <span className="btn-icon">✓</span> {submitLabel}</button>
                {onCancel ? (
                    <button className="btn btn-lg btn-default" type="button" onClick={onCancel}>
                        <span className="btn-icon">×</span> {tr('cancel')}</button>
                ) : (
                    <Link data-page-transition="backward" className="btn btn-lg btn-default" href={cancelHref ?? "/incomes"}><span className="btn-icon">×</span> {tr('cancel')}</Link>
                )}
            </div>
        </form>
    );
}
