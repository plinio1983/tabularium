'use client';

import {useTranslations, useLocale} from 'next-intl';
import {useRef, useState, type ComponentProps, type FormEvent} from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import CounterExpenseForm from './CounterExpenseForm';
import EntryTypeStep from './EntryTypeStep';
import RecordConversionModal from './RecordConversionModal';
import ExpenseTypeChoice, {type ExpenseCreationType} from './ExpenseTypeChoice';
import MobileFormStickyActions from './MobileFormStickyActions';
import ExpenseForm from '@/components/ExpenseForm';
import IncomeForm from '@/components/IncomeForm';
import {expenseConversionDefaults, expenseConversionTypes, type ExpenseConversionType} from '@/lib/record-conversion';

type ExpenseProps = ComponentProps<typeof ExpenseForm>;
type IncomeProps = ComponentProps<typeof IncomeForm>;
export type RecordConversionFormProps = {id: number; snapshot: string; returnHref: string; generatedFromRecurrence?: boolean; onClose?: () => void; onSaved?: () => void} & (
    {kind: 'expenses'; sourceType: ExpenseConversionType; formProps: ExpenseProps} |
    {kind: 'incomes'; sourceType: 'STANDARD' | 'CASH_REGISTER'; formProps: IncomeProps}
);
type Review = {warnings?: string[]; reviewToken: string; changes: Array<{label: string; before: string; after: string}>};

export default function RecordConversionForm(props: RecordConversionFormProps) {
    const tr = useTranslations('records');
    const router = useRouter();
    const inModal = props.kind === 'expenses' || Boolean(props.onClose);
    const conversionLabels: Record<string, string> = {
        PAYROLL: tr('salary'), TAX_CONTRIBUTION: tr('taxesAndContributions'), CASH_REGISTER: tr('receipt4'), COUNTER: tr('counterPurchase')
    };
    const typeLabel = (type: string) => type === 'STANDARD' ? props.kind === 'expenses' ? tr('oneOffExpense2') : tr('oneOffIncome2') : conversionLabels[type];
    const targets = props.kind === 'expenses' ? expenseConversionTypes : ['STANDARD', 'CASH_REGISTER'];
    const [target, setTarget] = useState('');
    const [typeConfirmed, setTypeConfirmed] = useState(false);
    const choiceTypes: Record<ExpenseConversionType, ExpenseCreationType> = {STANDARD: 'single', PAYROLL: 'payroll', TAX_CONTRIBUTION: 'tax', COUNTER: 'counter'};
    const [busy, setBusy] = useState(false);
    const busyRef = useRef(false);
    const [error, setError] = useState('');
    const [review, setReview] = useState<Review | null>(null);
    const pending = useRef<FormData | null>(null);
    const errorMessage = useRef<HTMLParagraphElement>(null);
    const reviewHeading = useRef<HTMLHeadingElement>(null);

    async function submit(data: FormData, mode: 'verify' | 'confirm' | 'saveMobileExpense' = 'verify') {
        if (busyRef.current) return;
        busyRef.current = true;
        setBusy(true);
        setError('');
        data.set('targetType', target);
        data.set('snapshot', props.snapshot);
        async function send(token?: string) {
            data.set('confirmed', String(Boolean(token)));
            if (token) data.set('reviewToken', token);
            else data.delete('reviewToken');
            const response = await fetch(`/api/${props.kind}/${props.id}/convert`, {method: 'POST', body: data});
            const payload = await response.json();
            if (!response.ok) throw new Error(payload.error || tr('unableToVerifyConversion'));
            return payload;
        }
        try {
            // The expense wizard already shows a summary. Verify and save the same form snapshot.
            let payload = await send(mode === 'confirm' ? review?.reviewToken : undefined);
            if (mode === 'saveMobileExpense' && !payload.saved) {
                if (!payload.reviewToken) throw new Error(tr('unableToVerifyConversion'));
                payload = await send(payload.reviewToken);
            }
            if (mode !== 'verify' && !payload.saved) throw new Error(tr('conversionNotSavedTryAgain'));
            if (payload.saved) {
                if (props.onSaved) props.onSaved();
                else if (props.kind === 'expenses') router.replace(props.returnHref, {scroll: false});
                else router.push(props.returnHref);
                router.refresh();
                // Navigation can leave the saved form mounted for another render.
                return;
            }
            pending.current = data;
            setReview(payload);
            requestAnimationFrame(() => reviewHeading.current?.focus());
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : tr('connectionUnavailableTryAgain'));
            requestAnimationFrame(() => errorMessage.current?.focus());
        }
        busyRef.current = false;
        setBusy(false);
    }

    const close = () => {if (!busyRef.current) {if (props.onClose) props.onClose(); else router.replace(props.returnHref, {scroll: false});}};
    const preserved = target === 'COUNTER' && props.generatedFromRecurrence ? tr('onePaymentForTheFullAmountMust') : target === 'COUNTER' ? props.kind === 'expenses' && props.formProps.initialExpense?.payments?.length ? tr('theFirstPaymentWillCoverTheFull') : tr('aPaymentForTheFullExpenseWill') : tr('paymentsIncomingPaymentsAndAttachmentsStayLinked');
    const payrollNote = tr('theOriginalAmountIsSuggestedAsNet');
    const typeChoice = props.kind === 'expenses' ? <ExpenseTypeChoice title={tr('selectTheTargetType')} selected={choiceTypes[target as ExpenseConversionType]}
                        availableTypes={expenseConversionTypes.map(type => choiceTypes[type])} disabledTypes={[choiceTypes[props.sourceType as ExpenseConversionType]]} showCounter onSelectCounter={() => {if (props.sourceType !== 'COUNTER') {setTarget('COUNTER'); setError('');}}} disabled={busy}
                        onSelect={choice => {
                            const type = expenseConversionTypes.find(type => choiceTypes[type] === choice);
                            if (type && type !== props.sourceType) {setTarget(type); setError('');}
                        }}/> : null;
    const content = <>
            <p className="field-note record-conversion-note">{preserved}</p>
            {props.generatedFromRecurrence ? <p className="field-note record-conversion-note">{tr('onlyThisTransactionWillChangeTheRecurrence')}</p> : null}
            {error ? <p className="text-critical" role="alert" tabIndex={-1} ref={errorMessage}>{error}</p> : null}
            <div hidden={Boolean(review)} className={props.kind === 'expenses' ? `expense-creation-stage ${typeConfirmed ? 'is-confirmed' : ''}` : undefined}>
                {props.kind === 'expenses' ? <>
                    <div className="form app-record-form single-expense-form app-form-wizard hidden-md-down">{typeChoice}</div>
                    <EntryTypeStep totalSteps={target === 'COUNTER' ? 3 : target === 'STANDARD' ? 7 : 6} confirmed={typeConfirmed}>
                        {typeChoice}
                    {!typeConfirmed && !review ? <MobileFormStickyActions currentStep={1} submitStep={2} onBack={() => undefined} onNext={() => setTypeConfirmed(true)} nextDisabled={!target || busy} onCancel={close} submitLabel={tr('next')}/> : null}
                    </EntryTypeStep>
                </> : <>
                <label className="full">{tr('convertTo2')}
                    <select value={target} disabled={busy} onChange={event => {setTarget(event.target.value); setError('');}}>
                        <option value="">{tr('selectTheNewType')}</option>
                        {targets.map(type => <option key={type} value={type} disabled={type === props.sourceType}>{typeLabel(type)}{type === props.sourceType ? " (attuale)" : ""}</option>)}
                    </select>
                </label>
                </>}
                {target ? <fieldset className={props.kind === 'expenses' ? 'expense-creation-form-stage' : undefined} disabled={busy} style={{border: 0, padding: 0, margin: 0, minWidth: 0}}>
                    {props.kind === 'expenses' ? <>
                        {target === 'PAYROLL' ? <p className="field-note record-conversion-note">{payrollNote}</p> : null}
                        {target === 'COUNTER' ? <CounterExpenseForm key={target} categories={props.formProps.categories} banks={props.formProps.banks} paymentMethods={props.formProps.paymentMethods}
                            initialExpense={{...props.formProps.initialExpense, amount: props.formProps.initialExpense?.amount?.toString(), vatRate: [0, 4, 10, 22].includes(Number(props.formProps.initialExpense?.vatRate)) ? Number(props.formProps.initialExpense?.vatRate) : 22, payments: props.formProps.initialExpense?.payments?.slice(0, 1)}}
                            lockPayment={Boolean(props.formProps.initialExpense?.payments?.length)}
                            lockPaymentDate={Boolean(props.generatedFromRecurrence && props.formProps.initialExpense?.payments?.length)}
                            mobileStepOffset={1} onBackToType={() => setTypeConfirmed(false)} onCancel={close}
                            hideMobileActions={!typeConfirmed || Boolean(review) || busy} onSubmitData={data => void submit(data)} submitLabel={tr('reviewConversion')}/>
                        : <ExpenseForm key={target} {...props.formProps}
                            initialExpense={expenseConversionDefaults(props.formProps.initialExpense!, target as ExpenseConversionType)}
                            action={`/api/${props.kind}/${props.id}/convert`} preserveLinkedRecords mobileStepOffset={1} onBackToType={() => setTypeConfirmed(false)} onCancel={close}
                            mobileConversion={{target: typeLabel(target), busy, generated: props.generatedFromRecurrence,
                                onSave: data => void submit(data, 'saveMobileExpense')}}
                            hideMobileActions={!typeConfirmed || Boolean(review)} onSubmitData={data => void submit(data)} submitLabel={tr('reviewConversion')} cancelHref={props.returnHref}/>}
                    </> : target === 'STANDARD' ? <IncomeForm key={target} {...props.formProps}
                        initialIncome={{...props.formProps.initialIncome, customerId: null}}
                        action={`/api/${props.kind}/${props.id}/convert`} preserveLinkedRecords onCancel={close} hideMobileActions={Boolean(review) || busy} onSubmitData={data => void submit(data)} submitLabel={tr('reviewConversion')} cancelHref={props.returnHref}/>
                        : <CashConversionForm formProps={props.formProps} onSubmit={data => void submit(data)}/>}
                </fieldset> : null}
            </div>
            {review ? <form className={`card record-conversion-review${inModal ? ' app-record-form app-form-wizard' : ''}`} onSubmit={event => {
                event.preventDefault();
                if (pending.current) void submit(pending.current, 'confirm');
            }}>
                <h3 tabIndex={-1} ref={reviewHeading}>{tr('confirmConversionTo')} {typeLabel(target)}</h3>
                <p>{tr('reviewTheChangesFieldsSpecificToThe')}</p>
                {review.warnings?.map(warning => <p key={warning} role="alert" className="text-critical">{warning}</p>)}
                <dl>{review.changes.map(change => <div key={change.label} className="conversion-change"><dt>{change.label}</dt><dd>{change.before} → <strong>{change.after}</strong></dd></div>)}</dl>
                <div className={inModal ? 'actions-row full form-actions-row form-sticky-actions' : 'form-actions'}>
                    <button type="button" className="btn btn-lg btn-default" disabled={busy} onClick={() => setReview(null)}><span className="btn-icon">←</span> {tr('backToForm')}</button>
                    <button type="submit" className="btn btn-lg btn-primary" disabled={busy}><span className="btn-icon">✓</span> {busy ? tr('converting') : tr('confirmConversion')}</button>
                </div>
                {inModal ? <MobileFormStickyActions currentStep={2} submitStep={2} onBack={() => {if (!busy) setReview(null);}} onNext={() => undefined} backLabel={tr('backToForm')} submitLabel={tr('confirmConversion')} submittingLabel={tr('converting')} isSubmitting={busy}/> : null}
            </form> : null}
    </>;
    if (inModal) return <RecordConversionModal title={tr('convert', {v0: props.kind === 'expenses' ? tr('expense2') : tr('income5'), v1: props.id})} description={tr('currentType', {v0: typeLabel(props.sourceType)})} help={<><p>{preserved}</p>{target === 'PAYROLL' ? <p>{payrollNote}</p> : null}</>} busy={busy} onClose={close}>{content}</RecordConversionModal>;
    return <div className="modal-page-wrap record-conversion"><div className="modal-card modal-card-wide modal-page-card">
        <div className="toolbar-card modal-toolbar-card">
            <div><h2>{tr('convertIncome')}{props.id}</h2><p className="muted">{tr('currentType2')} {typeLabel(props.sourceType)}</p></div>
            <Link data-page-transition="backward" className="btn btn-lg btn-default" href={props.returnHref}>{tr('cancel')}</Link>
        </div>
        {content}
    </div></div>;
}

function CashConversionForm({formProps, onSubmit}: {formProps: IncomeProps; onSubmit: (data: FormData) => void}) {
    const tr = useTranslations('records');
    const locale = useLocale();
    const source = formProps.initialIncome!;
    function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        onSubmit(new FormData(event.currentTarget));
    }
    return <form className="card form app-record-form" data-in-place-submit="true" onSubmit={handleSubmit}>
        <p className="field-note full">{tr('aReceiptRequiresOneIncomingPaymentFor')}</p>
        <label>{tr('amount')}<input name="amount" readOnly value={String(source.amount ?? '')}/></label>
        <label>{tr('dateReceived2')}<input readOnly value={source.credits?.[0]?.creditDate ? new Date(source.credits[0].creditDate).toLocaleDateString(locale) : tr('noIncomingPaymentsRecorded2')}/></label>
        <label>{tr('salesChannel2')}<select name="salesChannelId" defaultValue={source.salesChannelId} required>{formProps.salesChannels.map(channel => <option key={channel.id} value={channel.id}>{channel.name}</option>)}</select></label>
        <label>{tr('type')}<select name="isFiscal" defaultValue={String(source.isFiscal ?? true)}><option value="true">{tr('taxRelated')}</option><option value="false">{tr('nonTax2')}</option></select></label>
        <label>{tr('vat')}<select name="vatRate" defaultValue={[0,4,10,22].includes(Number(source.vatRate)) ? String(Number(source.vatRate)) : '22'}>{[0,4,10,22].map(rate => <option key={rate} value={rate}>{rate}%</option>)}</select></label>
        <label className="full">{tr('description')}<input name="description" defaultValue={source.description ?? ''} maxLength={200}/></label>
        <label className="full">{tr('notes')}<textarea name="notes" defaultValue={source.notes ?? ''}/></label>
        <div className="form-actions full"><button className="btn btn-lg btn-primary" type="submit">{tr('reviewConversion')}</button></div>
    </form>;
}
