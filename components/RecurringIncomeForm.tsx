'use client';

import {useTranslations, useLocale} from 'next-intl';
import AmountFiscalOptions from '@/components/AmountFiscalOptions';
import Link from 'next/link';
import InfoHint from '@/components/InfoHint';
import {BillingPeriodChoices, CadenceChoices, WeekdayChoices} from '@/components/RecurringScheduleChoices';
import {weekdayLabel, weekdayFromDate} from '@/lib/recurring-cadence';
import {FormEvent, useLayoutEffect, useRef, useState} from 'react';
import {usePathname, useRouter} from 'next/navigation';
import MobileFormStickyActions from '@/components/MobileFormStickyActions';
import {CurrencyInput} from '@/components/CurrencyInput';
import {applyCurrencyInputKeyWithState, formatCurrencyInput, resetCurrencyInput} from '@/lib/currency-input';
import {DateField, FormField, SelectField} from '@/components/FormControls';
import CustomerAutocomplete from '@/components/CustomerAutocomplete';
import DescriptionAutocomplete from '@/components/DescriptionAutocomplete';
import {useCompanyTimeZone} from '@/components/CompanyTimeZoneProvider';
import {dateInputInTimeZone, zonedCalendarParts} from '@/lib/company-time';
import {formatCompactDate} from '@/lib/date-format';
import {resolveCustomerSalesChannelId} from '@/lib/customer-defaults';
import IncomeTypeChoice from '@/components/IncomeTypeChoice';

type Option = { id: number; name: string; icon?: string | null; isDefault?: boolean | null; isFallback?: boolean | null };
type Customer = { id: number; businessName: string; alias?: string | null; systemRole?: string | null; defaultSalesChannelId?: number | null };
type Initial = Record<string, any>;

const dayOptions = Array.from({length: 30}, (_, index) => ({value: index + 1, label: String(index + 1)}));

export default function RecurringIncomeForm({
                                                action,
                                                cancelHref,
                                                onCancel,
                                                onSaved,
                                                onSwitchToSingle,
                                                mobileStepOffset = 0,
                                                onBackToType,
                                                hideMobileActions = false,
                                                channels,
                                                customers,
                                                methods,
                                                banks,
                                                initial,
                                                editId
                                            }: {
    action: string;
    cancelHref: string;
    onCancel?: () => void;
    onSaved?: () => void;
    mobileStepOffset?: number;
    onBackToType?: () => void;
    hideMobileActions?: boolean;
    onSwitchToSingle?: () => void;
    channels: Option[];
    customers: Customer[];
    methods: Option[];
    banks: Option[];
    initial?: Initial;
    editId?: number;
}) {
    const tr = useTranslations('records');
    const locale = useLocale();
    const labels = [tr('recurrence'), tr('details'), tr('amount'), tr('incomingPayment'), tr('summary2')];
    const monthOptions = [tr('january'), tr('february'), tr('march'), tr('april'), tr('may'), tr('june'), tr('july'), tr('august'), tr('september'), tr('october'), tr('november'), tr('december')];
    const timeZone = useCompanyTimeZone();
    const today = dateInputInTimeZone(timeZone);
    const currentParts = zonedCalendarParts(new Date(), timeZone);
    const router = useRouter();
    const fromRecurringIncomes = usePathname() === '/recurring-incomes';
    const formRef = useRef<HTMLFormElement>(null);
    const amountRef = useRef<HTMLInputElement>(null);
    const amountKeyStateRef = useRef<{ separatorDigits: 0 | 1 | null }>({separatorDigits: null});
    const [step, setStep] = useState(1);
    const [automatic, setAutomatic] = useState(Boolean(initial?.isAutomaticCredit));
    const [cadence, setCadence] = useState(initial?.cadence ?? 'MONTHLY');
    const [billingMode, setBillingMode] = useState(initial?.billingPeriodMode ?? 'SAME_MONTH');
    const [fiscal, setFiscal] = useState(initial?.isFiscal ?? true);
    const [vatRate, setVatRate] = useState(initial?.vatRate?.toString?.() ?? '22');
    const [amount, setAmount] = useState(formatCurrencyInput(initial?.amount?.toString?.() ?? ''));
    const [startDate, setStartDate] = useState(initial?.startDate ? new Date(initial.startDate).toISOString().slice(0, 10) : today);
    const [hasEndDate, setHasEndDate] = useState(Boolean(initial?.endDate));
    const [endDate, setEndDate] = useState(initial?.endDate ? new Date(initial.endDate).toISOString().slice(0, 10) : '');
    const [creditDay, setCreditDay] = useState(String(Math.min(30, initial?.creditDay ?? currentParts?.day ?? 1)));
    const [creditMonth, setCreditMonth] = useState(String(initial?.creditMonth ?? currentParts?.month ?? 1));
    const initialCustomer = customers.find(customer => customer.id === initial?.customerId);
    const [channelId, setChannelId] = useState(String(initial?.salesChannelId ?? resolveCustomerSalesChannelId(channels, initialCustomer?.defaultSalesChannelId) ?? ''));
    const [methodId, setMethodId] = useState(String(initial?.paymentMethodId ?? ''));
    const [bankId, setBankId] = useState(String(initial?.bankId ?? ''));
    const [billingMonth, setBillingMonth] = useState(String(initial?.billingMonth ?? ''));
    const [customerName, setCustomerName] = useState(customers.find(customer => customer.id === initial?.customerId)?.businessName ?? '');
    const [description, setDescription] = useState(initial?.description ?? '');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');

    useLayoutEffect(() => {
        if (formRef.current) formRef.current.scrollTop = 0;
    }, [step, hideMobileActions]);

    function goNext() {
        if (step === 3) {
            const value = Number(amount.replace(/\./g, '').replace(',', '.'));
            const valid = Number.isFinite(value) && value > 0;
            amountRef.current?.setCustomValidity(valid ? '' : tr('enterAnAmountGreaterThanZero'));
            if (!valid) {
                amountRef.current?.reportValidity();
                amountRef.current?.focus();
                return;
            }
        }
        const form = formRef.current;
        const section = form?.querySelector<HTMLElement>(`.recurring-income-step-${step}`);
        const invalid = section ? Array.from(section.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input,select,textarea')).find(control => !control.checkValidity()) : null;
        if (invalid) {
            invalid.reportValidity();
            invalid.focus();
            return;
        }
        setStep(value => Math.min(5, value + 1));
    }

    function appendAmountKey(key: string) {
        amountRef.current?.setCustomValidity('');
        setAmount(current => applyCurrencyInputKeyWithState(current, key, amountKeyStateRef.current));
        focusAmount();
    }

    function focusAmount() {
        requestAnimationFrame(() => amountRef.current?.focus({preventScroll: true}));
    }

    const amountValue = Number(amount.replace(/\./g, '').replace(',', '.')) || 0;
    const formatEuro = (value: number) => new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: 'EUR'
    }).format(value);

    async function submit(event: FormEvent<HTMLFormElement>) {
        if (!(amountValue > 0)) {
            event.preventDefault();
            setStep(3);
            amountRef.current?.setCustomValidity(tr('enterAnAmountGreaterThanZero'));
            requestAnimationFrame(() => {
                amountRef.current?.reportValidity();
                amountRef.current?.focus();
            });
            return;
        }
        if (!editId) return;
        event.preventDefault();
        setError('');
        setSubmitting(true);
        try {
            const response = await fetch(`/api/recurring-incomes/${editId}`, {
                method: 'PUT',
                body: new FormData(event.currentTarget)
            });
            if (!response.ok) {
                const body = await response.json().catch(() => null);
                throw new Error(body?.error ?? tr('saveFailed'));
            }
            if (onSaved) onSaved();
            else {
                router.push(`${cancelHref}${cancelHref.includes('?') ? '&' : '?'}saved=updated`);
                router.refresh();
            }
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : tr('saveFailed'));
        } finally {
            setSubmitting(false);
        }
    }

    const displayStep = step + mobileStepOffset;
    const totalSteps = 5 + mobileStepOffset;
    const stepLabel = tr('stepOf', {v0: displayStep, v1: totalSteps});

    return <form ref={formRef} className={`form income-form app-record-form recurring-record-form recurring-income-form app-form-wizard income-mobile-wizard recurring-form-wizard app-form-wizard-current-${step}${mobileStepOffset ? " expense-type-step-external" : ""}${mobileStepOffset && hideMobileActions ? " hidden-md-down" : ""}`} action={editId ? undefined : action} method="post" onSubmit={submit}>
        <div className="app-form-wizard-header full">
            <div className="app-form-wizard-heading">
                <span>{stepLabel}</span><strong>{labels[step - 1]}</strong></div>
            <InfoHint compactOnly title={tr('stepInformation')}>{[tr('startDateFrequencyAndScheduledDayWeekly2'), tr('customerChannelAndDescription'), tr('amountTaxTreatmentAndVat'), tr('automaticReceiptMethodAndBank'), tr('reviewTheDetailsBeforeSaving')][step - 1]}</InfoHint>
                <div className="app-form-wizard-progress" aria-label={stepLabel}><span style={{width: `${displayStep / totalSteps * 100}%`}}/></div>
        </div>
        {!fromRecurringIncomes && <IncomeTypeChoice
            selected="recurring"
            className="app-form-wizard-step app-form-wizard-step-1"
            disabled={Boolean(editId)}
            onSelect={type => type === 'single' && onSwitchToSingle?.()}
        />}

        <details className="form-section full recurring-form-section recurring-document-section recurring-dates-section recurring-income-step-1 app-form-wizard-step app-form-wizard-step-1" open>
            <summary><span className="info-label-row"><span>{tr('recurrenceAndDueDate')}</span><InfoHint compactOnly title={tr('recurrenceAndDueDate')}>{tr('startDateFrequencyAndScheduledDay2')}</InfoHint></span><small className="info-hint-desktop-text">{tr('startDateFrequencyAndScheduledDay2')}</small>
            </summary>
            <div className="form-section-grid recurring-form-section-grid">

                {initial ? <p className="muted full">{tr('toSwitchToOrFromWeeklyOr2')}</p> : null}
                <DateField label={tr('startDate2')} name="startDate" value={startDate} onChange={setStartDate} required/>
                <CadenceChoices label={tr('frequency3')} hint={cadence === 'WEEKLY' ? tr('theFirstEntryFallsOnTheChosen') : undefined} value={cadence} onChange={next => {
                    if ((next === 'WEEKLY') !== (cadence === 'WEEKLY')) setCreditDay(String(next === 'WEEKLY' ? weekdayFromDate(startDate || today) : 1));
                    setCadence(next);
                }}/>
                {cadence === 'WEEKLY' ? <WeekdayChoices name="creditDay" value={creditDay} onChange={setCreditDay}/> :
                    <SelectField label={tr('receiptDay')} icon="№" name="creditDay" value={creditDay} onChange={setCreditDay} required options={dayOptions}/>}
                {['YEARLY', 'EVERY_2_YEARS'].includes(cadence) ?
                    <SelectField label={tr('receiptMonth')} icon="▦" name="creditMonth" value={creditMonth} onChange={setCreditMonth} required options={monthOptions.map((label, index) => ({
                        value: index + 1,
                        label
                    }))}/> : null}
                <div className="switch-toggle-field switch-inline wide push-down">
                    <div className="switch-toggle-field-label app-form-field-label">
                        <span className="app-form-field-icon" aria-hidden="true">◷</span><span className="app-form-label">{tr('setEndDate')}</span>
                    </div>
                    <label className="switch"><input type="checkbox" checked={hasEndDate} onChange={event => setHasEndDate(event.currentTarget.checked)}/><span className="slider"/></label>
                </div>
                {hasEndDate ?
                    <DateField label={tr('endDate')} name="endDate" value={endDate} onChange={setEndDate} min={startDate} required/> : null}
            </div>
        </details>

        <details className="form-section full recurring-form-section income-form-section income-document-section recurring-document-section recurring-details-section recurring-income-step-2 app-form-wizard-step app-form-wizard-step-2" open>
            <summary><span className="info-label-row"><span>{tr('customerAndDetails')}</span><InfoHint compactOnly title={tr('customerAndDetails')}>{tr('customerChannelAndDescription2')}</InfoHint></span><small className="info-hint-desktop-text">{tr('customerChannelAndDescription2')}</small></summary>
            <div className="form-section-grid recurring-form-section-grid">
                <CustomerAutocomplete customers={customers} salesChannels={channels} initialCustomerId={initial?.customerId}
                                      onValueChange={setCustomerName}
                                      onCustomerSelected={customer => {
                                          if (!customer) return;
                                          setChannelId(String(resolveCustomerSalesChannelId(channels, customer.defaultSalesChannelId) ?? ''));
                                      }} wizardStepClass="app-form-wizard-step app-form-wizard-step-2"/>
                <SelectField label={tr('salesChannel2')} icon="▣" name="salesChannelId" value={channelId} onChange={setChannelId} required options={channels.map(option => ({
                    value: option.id,
                    label: option.name
                }))}/>
                <DescriptionAutocomplete endpoint="/api/income-descriptions" label={tr('description')} placeholder={tr('incomeDescription')} initialValue={initial?.description ?? ''} onValueChange={setDescription} required className="full"/>
            </div>
        </details>

        <details className="form-section full recurring-form-section income-form-section recurring-document-section income-amount-section recurring-income-step-3 app-form-wizard-step app-form-wizard-step-3" open>
            <summary><span className="info-label-row"><span>{tr('amountAndVat')}</span><InfoHint compactOnly title={tr('amountAndVat')}>{tr('taxTreatmentAmountAndVatRate')}</InfoHint></span><small className="info-hint-desktop-text">{tr('taxTreatmentAmountAndVatRate')}</small></summary>
            <div className="form-section-grid recurring-form-section-grid">
                <div className="amount-vat-row full recurring-wizard-amount amount-fiscal-layout">
                    <div className="recurring-wizard-amount-entry full amount-fiscal-entry">
                        <input type="hidden" name="isFiscal" value={String(fiscal)}/>
                        <div className="recurring-amount-control flex-grow amount-fiscal-control">
                            <label className="recurring-wizard-amount-field"><span className="app-form-field-label"><span className="app-form-field-icon" aria-hidden="true">€</span><span>{tr('amountIncludingVat')}</span></span>
                                <div>
                                    <div className="amount-input-row">
                                    <div className="money-input">
                                        <span>€</span><CurrencyInput ref={amountRef} value={amount} suppressSoftKeyboard clearable
                                                                    onClear={() => resetCurrencyInput(amountKeyStateRef.current)} onValueChange={value => {
                                        amountRef.current?.setCustomValidity('');
                                        setAmount(value);
                                    }} required aria-label={tr('recurringIncomeAmount')}/></div>
                                        <div className="amount-input-net amount-net-mobile-only" aria-live="polite">
                                            <div className="text-muted net-label hidden-sm-down">{tr('net')}</div>
                                            <strong>{formatEuro(fiscal ? amountValue / (1 + Number(vatRate || 0) / 100) : amountValue)}</strong>
                                        </div>
                                    </div>
                                    <input type="hidden" name="amount" value={amount.replace(/\./g, '').replace(',', '.')}/>
                                </div>
                            </label>
                            <AmountFiscalOptions disabled={submitting} fiscal={fiscal} vatRate={vatRate} onFiscalChange={value => {setFiscal(value); focusAmount();}} onVatChange={value => {setVatRate(value); focusAmount();}}/>
                        </div>
                    </div>
                    <input type="hidden" name="vatRate" value={fiscal ? vatRate : '0'}/>
                    <div className="app-amount-keypad full" aria-label={tr('numberPad')}>{['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'backspace'].map(key =>
                        <button type="button" key={key} aria-label={key === 'backspace' ? tr('deleteLastDigit') : key} onMouseDown={event => event.preventDefault()} onClick={() => appendAmountKey(key)}>{key === 'backspace' ? <span className="btn-icon">⌫</span> : key}</button>)}</div>
                    <AmountFiscalOptions mobile disabled={submitting} fiscal={fiscal} vatRate={vatRate} onFiscalChange={value => {setFiscal(value); focusAmount();}} onVatChange={value => {setVatRate(value); focusAmount();}}/>
                </div>
            </div>
        </details>

        <details className="form-section full recurring-form-section income-form-section income-payment-section recurring-payment-section recurring-income-step-4 app-form-wizard-step app-form-wizard-step-4" open>
            <summary><span className="info-label-row"><span>{tr('incomingPayment')}</span><InfoHint compactOnly title={tr('incomingPayment')}>{tr('automationMethodBankAndAccrualPeriod')}</InfoHint></span><small className="info-hint-desktop-text">{tr('automationMethodBankAndAccrualPeriod')}</small></summary>
            <div className="form-section-grid recurring-form-section-grid">
                <BillingPeriodChoices label={tr('accrualPeriod2')} customLabel={tr('specificMonth')} value={billingMode} onChange={setBillingMode}/>
                {billingMode === 'CUSTOM_MONTH' ?
                    <SelectField label={tr('accrualMonth2')} icon="▦" name="billingMonth" value={billingMonth} onChange={setBillingMonth} required options={[{
                        value: '',
                        label: tr('selectMonth'),
                        disabled: true
                    }, ...monthOptions.map((label, index) => ({value: index + 1, label}))]}/> : null}
                <div className="app-form-field switch-toggle-field recurring-accrual-toggle switch-inline wide push-down">
                    <div className="switch-toggle-field-label app-form-field-label">
                        <span className="app-form-field-icon">⇆</span><span className="app-form-label">{tr('automaticReceipt')}</span>
                    </div>
                    <label className="switch"><input type="checkbox" name="isAutomaticCredit" checked={automatic} onChange={e => setAutomatic(e.target.checked)}/><span className="slider"/></label>
                </div>
                <SelectField label={tr('receivingMethod')} icon="▣" name="paymentMethodId" value={methodId} onChange={setMethodId} disabled={!automatic} required={automatic} options={[{
                    value: '',
                    label: tr('selectMethod')
                }, ...methods.map(x => ({value: x.id, label: x.name}))]}/>
                <SelectField label={tr('bank')} icon="▥" name="bankId" value={bankId} onChange={setBankId} disabled={!automatic} required={automatic} options={[{
                    value: '',
                    label: tr('selectBank')
                }, ...banks.map(x => ({value: x.id, label: x.name}))]}/>
            </div>
        </details>

        <section className="expense-review-step record-review-step full recurring-income-step-5 app-form-wizard-step app-form-wizard-step-5" aria-label={tr('recurringIncomeSummary')}>
            <div className="record-review-heading">
                <div><span className="record-review-kicker">{tr('reviewBeforeSaving')}</span>
                    <h3>{tr('recurringIncomeSummary2')}</h3></div>
                <strong>{formatEuro(amountValue)}</strong>
            </div>
            <div className="record-review-grid">
                        <div className="record-review-item"><i aria-hidden="true">↻</i><span>{tr('recurrence')}<strong>{({
                            WEEKLY: tr('weekly'), MONTHLY: tr('monthly'),
                            EVERY_2_MONTHS: tr('every2Months'),
                            EVERY_3_MONTHS: tr('every3Months'),
                            EVERY_6_MONTHS: tr('every6Months'),
                            YEARLY: tr('yearly'),
                            EVERY_2_YEARS: tr('every2Years')
                        } as Record<string, string>)[cadence]} · {cadence === "WEEKLY" ? weekdayLabel(creditDay, locale) : tr('recordDay', {day: creditDay})}</strong></span></div>
                        <div className="record-review-item">
                            <i aria-hidden="true">◷</i><span>{tr('startDate2')}<strong>{startDate ? formatCompactDate(startDate, locale) : tr('notSpecified2')}</strong></span>
                        </div>
                        <div className="record-review-item">
                            <i aria-hidden="true">⌛</i><span>{tr('endDate')}<strong>{hasEndDate && endDate ? formatCompactDate(endDate, locale) : tr('noEndDate')}</strong></span>
                        </div>
                        <div className="record-review-item wide">
                            <i aria-hidden="true">◎</i><span>{tr('customer')}<strong>{customerName || tr('notSpecified')}</strong></span>
                        </div>
                        <div className="record-review-item wide">
                            <i aria-hidden="true">≡</i><span>{tr('description')}<strong>{description || tr('notSpecified2')}</strong></span>
                        </div>
                        <div className="record-review-item">
                            <i aria-hidden="true">▤</i><span>{tr('taxVat')}<strong>{fiscal ? tr('yes2', {v0: vatRate}) : tr('no0')}</strong></span>
                        </div>
                        <div className="record-review-item">
                            <i aria-hidden="true">▦</i><span>{tr('accrualPeriod3')}<strong>{billingMode === 'SAME_MONTH' ? tr('sameMonth') : billingMode === 'NEXT_MONTH' ? tr('nextMonth') : monthOptions[Number(billingMonth) - 1] || tr('specificMonth')}</strong></span>
                        </div>
                        <div className="record-review-item wide">
                            <i aria-hidden="true">€</i><span>{tr('incomingPayment')}<strong>{automatic ? `${methods.find(method => String(method.id) === methodId)?.name ?? tr('methodUnspecified')} · ${banks.find(bank => String(bank.id) === bankId)?.name ?? tr('bankUnspecified')}` : tr('manual')}</strong></span>
                        </div>
            </div>
            <label className="card full expense-review-notes expense-review-notes-mobile">
                {tr('notes')}
                <textarea name="notes" rows={3} defaultValue={initial?.notes ?? ''}/>
            </label>
            {editId ? <div className="switch-toggle-field">
                <div className="switch-toggle-field-label"><label>{tr('activeRule')}</label></div>
                <label className="switch"><input type="checkbox" name="isActive" defaultChecked={initial?.isActive ?? true}/><span className="slider"/></label>
            </div> : null}
        </section>

        {!hideMobileActions && <MobileFormStickyActions currentStep={displayStep} submitStep={totalSteps}
            onBack={step === 1 && onBackToType ? onBackToType : () => setStep(value => Math.max(1, value - 1))}
            onNext={goNext} onCancel={onCancel} cancelHref={cancelHref} submitLabel={tr('saveIncome')} isSubmitting={submitting} error={error}/>}
        <div className="actions-row full form-actions-row form-sticky-actions">{error ?
            <p className="inline-warning full">{error}</p> : null}
            <button className="btn btn-lg btn-primary" type="submit" disabled={submitting}><span className="btn-icon">✓</span> {submitting ? tr('saving2') : tr('saveIncome')}</button>
            {onCancel ? <button className="btn btn-lg btn-default" type="button" onClick={onCancel}><span className="btn-icon">×</span> {tr('cancel')}</button> :
                <Link data-page-transition="backward" className="btn btn-lg btn-default" href={cancelHref}><span className="btn-icon">×</span> {tr('cancel')}</Link>}</div>
    </form>;
}
