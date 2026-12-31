import {statusText, type RecordTranslator} from '@/i18n/record-status';
import {getTranslations, getLocale} from 'next-intl/server';
import {loadReceivingMethods} from '@/lib/load-receiving-methods';
import {proformaPaymentOptions} from '@/lib/proforma-payment-options';
import {incomeVatAmount, existingReceiptLines, receiptLineSummary} from '@/lib/cash-register-lines';
import {incomeTypeLabel} from '@/lib/record-type-label';
import InfoHint from '@/components/InfoHint';
import RecordDetailDocument from '@/components/RecordDetailDocument';
import RecordDetailAmount from '@/components/RecordDetailAmount';
import {summarizeProforma} from '@/lib/proforma';
import ProformaSummary from '@/components/ProformaSummary';
import ProformaActions from '@/components/ProformaActions';
import {canConvertIncome} from '@/lib/record-conversion';
import BulkExpenseAttachmentsModal from '@/components/BulkExpenseAttachmentsModal';
import DetailActionsBar from '@/components/DetailActionsBar';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {prisma} from '@/lib/prisma';
import RecurringIncomeEditModal from '@/components/RecurringIncomeEditModal';
import IncomeEditModalController from '@/components/IncomeEditModalController';
import DetailBackButton from '@/components/DetailBackButton';
import ActionFeedbackBanner from '@/components/ActionFeedbackBanner';
import DeleteActionButton from '@/components/DeleteActionButton';
import {euro} from '@/lib/money';
import {hasWorkspaceRole, workspaceOperationalRoles, requireWorkspace} from '@/lib/auth';
import {orderBanks, orderPaymentMethods} from '@/lib/workspace-defaults';
import {detailBackHref} from '@/lib/detail-navigation';
import {
    badgeClass,
    fiscalStyles,
    incomeCreditStatusStyles,
    incomeInvoiceStatusStyles,
    salesChannelTone
} from '@/lib/income-ui';
import {vatRateLabel, yesNoStyles} from "@/lib/expense-ui";
import {incomeCreditSummary} from '@/lib/income-credits';
import {incomeCreditState, isIncomeOverdue} from '@/lib/income-status';
import {dueStatusLabel} from '@/lib/due-status-label';

function vatAmountFromGross(amount: number, vatRate: number) {
    if (!vatRate) return 0;
    return amount * (vatRate / (100 + vatRate));
}

function booleanBadge(value: boolean) {
    const item = value ? fiscalStyles.yes : fiscalStyles.no;
    return <span className={badgeClass(item.className)}>{item.icon} {item.label}</span>;
}

function booleanBadgeSimple(value: boolean, tr: RecordTranslator) {
    const item = value ? fiscalStyles.yes : fiscalStyles.no;
    return `${item.icon} ${value ? tr('yes') : tr('no')}`;
}

export default async function IncomeDetailPage({params, searchParams}: {
    params: Promise<{ id: string }>;
    searchParams?: Promise<Record<string, string | string[] | undefined>>
}) {
    const tr = await getTranslations('records');
    const locale = await getLocale();
    function dateLabel(value?: Date | null) {
        if (!value) return '-';
        const formatted = new Intl.DateTimeFormat(locale, {
            day: 'numeric',
            month: 'long',
            year: 'numeric'
        }).format(value);
        return formatted.replace(/\b([a-zàèéìòù])/, match => match.toUpperCase());
    }
    function compactDateLabel(value?: Date | null) {
        if (!value) return '-';
        const parts = new Intl.DateTimeFormat(locale, {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            timeZone: 'UTC'
        }).formatToParts(value);
        const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(item => item.type === type)?.value ?? '';
        const month = part('month').replace('.', '');
        return `${part('day')} ${month.charAt(0).toUpperCase()}${month.slice(1)} ${part('year')}`;
    }
    function formatPeriod(month: number, year: number) {
        const monthName = new Intl.DateTimeFormat(locale, {month: 'long'}).format(new Date(year, month - 1, 1));
        return `${monthName.charAt(0).toUpperCase()}${monthName.slice(1)} ${year}`;
    }
    function fiscalBadge(value: boolean) {
        const item = value ? yesNoStyles.yes : yesNoStyles.no;
        const label = value ? '✓ ' + tr('taxRelated') : tr('nonTax');
        return <span className={badgeClass(item.className)}>{label}</span>;
    }
    const current = await requireWorkspace('/incomes');
    const {id} = await params;
    const query = (await searchParams) ?? {};
    const rawReturnTo = Array.isArray(query.returnTo) ? query.returnTo[0] : query.returnTo;
    const returnTo = detailBackHref(rawReturnTo, `/incomes/${id}`, '/incomes');
    const encodedReturnTo = encodeURIComponent(returnTo);
    const currentDetailReturnTo = `/incomes/${id}?returnTo=${encodedReturnTo}`;
    const [income, banks, paymentMethods, salesChannels, customers] = await Promise.all([
        prisma.income.findFirst({
            where: {id: Number(id), workspaceId: current.workspace.id, companyId: current.company.id},
            include: {
                recurringIncome: hasWorkspaceRole(current.membership.role, workspaceOperationalRoles),
                paymentMethodRef: true,
                creditBank: true,
                salesChannelRef: true,
                incomeCategory: {select: {name: true, icon: true}},
                customer: true,
                credits: {include: {paymentMethod: true, bank: true}, orderBy: [{creditDate: 'asc'}, {id: 'asc'}]},
                attachments: {orderBy: {id: 'asc'}}, receiptLines: {orderBy: {position: 'asc'}}
            }
        }),
        prisma.bank.findMany({where: {workspaceId: current.workspace.id}}),
        prisma.paymentMethod.findMany({where: {workspaceId: current.workspace.id}}),
        prisma.incomeSalesChannel.findMany({where: {workspaceId: current.workspace.id}, orderBy: [{sortOrder: 'asc'}, {name: 'asc'}]}),
        prisma.customer.findMany({where: {workspaceId: current.workspace.id}, orderBy: {businessName: 'asc'}})
    ]);
    if (!income) notFound();
    const rule = income.recurringIncome;
    const recurringIncome = rule && rule.workspaceId === current.workspace.id && rule.companyId === current.company.id
        ? {...rule, amount: rule.amount.toString(), vatRate: rule.vatRate.toString()} : null;
    const orderedBanks = orderBanks(banks).map(bank => ({...bank, isPrimary: bank.id === current.company.primaryBankId}));
    const incomePaymentMethods = orderPaymentMethods(paymentMethods, 'INCOME');

    const amount = Number(income.amount.toString());
    const creditSummary = incomeCreditSummary(income);
    const vatRate = Number(income.vatRate.toString());
    const vatAmount = incomeVatAmount(income);
    const receiptSummary = income.incomeType === 'CASH_REGISTER' ? receiptLineSummary(existingReceiptLines(income)) : null;
    const proforma = summarizeProforma(income.proforma);
    const pdfPayments = proforma && hasWorkspaceRole(current.membership.role, workspaceOperationalRoles)
        ? proformaPaymentOptions(await loadReceivingMethods(current.company.id,current.workspace.id), proforma.data.payments,
            income.creditBank.workspaceId === current.workspace.id ? income.creditBank.iban : null)
        : [];
    const receiptVatLabel = proforma ? [...proforma.byRate.keys()].join('% / ') + '%' : receiptSummary?.mixed ? tr('mixedVat') : vatRateLabel(vatRate);
    const netAmount = amount - vatAmount;
    // const supplierName = income.description?.trim() || 'Non indicato';
    const customerName = income.customer?.businessName?.trim() || tr('notSpecified');
    const title = customerName !== 'Non indicato' ? customerName : tr('income', {v0: income.salesChannelRef.name});
    const incomePaymentMethodName = income.paymentMethodRef.name;
    const incomeCreditChannelName = income.creditBank.name;
    const salesTone = salesChannelTone(income.salesChannelRef.code);
    const invoiceStyle = incomeInvoiceStatusStyles[income.invoiceStatus || 'NONE'] ?? incomeInvoiceStatusStyles.NONE;
    const currentCreditState = incomeCreditState(income, new Date(), current.company.timeZone);
    const creditStatus = incomeCreditStatusStyles[currentCreditState];
    const isOverdue = isIncomeOverdue(income, new Date(), current.company.timeZone);
    const creditStatusLabel = isOverdue
        ? dueStatusLabel({locale, tr,
            dueDate: income.dueDate,
            isComplete: false,
            isPartial: creditSummary.credited > 0.005,
            completeLabel: tr('received2'),
            pendingFallback: statusText(currentCreditState, tr),
            timeZone: current.company.timeZone
        })
        : statusText(currentCreditState, tr);
    const detailToneClass = isOverdue
        ? 'income-row-overdue'
        : income.invoiceStatus === 'NON_INVIATA' || income.invoiceStatus === 'PARZIALE'
            ? 'income-row-warning'
            : '';
    const flashMessages = {
        savedMessages: {
            created: tr('incomeCreated'),
            updated: tr('incomeUpdated'),
            deleted: tr('incomeRemoved')
        },
        errorMessages: {
            invalid: tr('checkTheIncomeFields'),
            invalid_attachment: tr('invalidAttachmentUsePdfJpgPngWebp'),
            not_found: tr('incomeNotFound'),
            in_use: tr('thisIncomeIsLinkedToOtherTransactions')
        }
    };

    return <div className="grid record-detail-page income-detail-page">
        <IncomeEditModalController
            returnTo={currentDetailReturnTo}
            banks={orderedBanks.map(bank => ({id: bank.id, name: bank.name, icon: bank.icon, isFallback: bank.isFallback, isPrimary: bank.isPrimary}))}
            paymentMethods={incomePaymentMethods.map(method => ({
                id: method.id,
                name: method.name,
                icon: method.icon,
                kind: method.kind,
                isFallback: method.isFallback,
                isIncomeDefault: method.isIncomeDefault
            }))}
            salesChannels={salesChannels}
            customers={customers}
        />
        <ActionFeedbackBanner
            searchParams={query}
            savedMessages={flashMessages.savedMessages}
            errorMessages={flashMessages.errorMessages}
            defaultSavedMessage={tr('operationCompleted')}
            defaultErrorMessage={tr('unableToCompleteTheOperation')}
        />

        <div className="record-detail-shell">
            <RecordDetailDocument actionsInsideOnMobile className={['record-detail-document', 'income-detail-document', detailToneClass].filter(Boolean).join(' ')} actions={
                <div className="record-detail-action-row record-detail-responsive-actions">
                <div className="left-side">
                    <DetailBackButton href={returnTo} />
                </div>
                <div className="right-side">
                    <DetailActionsBar
                        primary={null}
                        secondary={<>
                            {recurringIncome ? <RecurringIncomeEditModal items={[recurringIncome]} channels={salesChannels}
                                customers={customers} methods={incomePaymentMethods} banks={orderedBanks}>
                                <button className="btn btn-lg btn-option" type="button" data-recurring-income-edit-id={recurringIncome.id}>
                                    <span className="btn-icon" aria-hidden="true">↻</span> {tr('editRecurrence')}
                                </button>
                            </RecurringIncomeEditModal> : null}
                            {proforma && income.proformaNumber && hasWorkspaceRole(current.membership.role, workspaceOperationalRoles) && <ProformaActions
                                options={pdfPayments} id={income.id} number={income.proformaNumber} email={income.customer?.email ?? ''} company={current.company.name}/>}
                            <button className="btn btn-lg btn-option" type="button" data-income-copy-id={income.id}><span className="btn-icon">⧉</span> {tr('copy')}</button>
                            {hasWorkspaceRole(current.membership.role, workspaceOperationalRoles) && canConvertIncome(income) ? <Link className="btn btn-lg btn-option" href={`/incomes/${income.id}/convert`}><span className="btn-icon">⇄</span> {tr('convertType')}</Link> : null}
                            <button className="btn btn-lg btn-option" type="button" data-income-attachments-id={income.id}><span className="btn-icon">📎</span> {tr('editAttachments')}</button>
                            <BulkExpenseAttachmentsModal formId="income-detail-download" recordIds={[income.id]} disabled={!income.attachments.length} endpoint="/api/incomes/attachments/archive" subject="incassi"/>
                            <DeleteActionButton action={'/api/incomes/' + income.id + '?returnTo=' + encodedReturnTo} confirmMessage={tr('removeThisIncomeThisActionCannotBe')} className="btn btn-lg btn-option detail-actions-delete"><span className="btn-icon">🗑</span> {tr('delete')}</DeleteActionButton>
                        </>}
                    />
                </div>
            </div>
            }>
                <section className="record-detail-hero">
                    <div>
                        <div className="record-detail-title-block">
                            <p className="record-detail-kicker">{tr('income2')}{income.id}</p>
                            <h1>{income.customer ? <Link href={`/clients/${income.customer.id}`}>{title}</Link> : title}</h1>
                            <div className="record-detail-meta-line income-detail-category">
                                <span>{income.incomeCategory.icon} {income.incomeCategory.name}</span>
                            </div>
                            {!proforma && <div className="income-detail-description income-description-text">{income.description?.trim()}</div>}
                        </div>
                    </div>

                    <aside className="record-detail-amount-panel">
                        <div className="record-detail-amount-panel-header-row">
                            <span className="record-detail-amount-panel-header">{tr('vatIncluded')}</span>
                            <strong className="badge">{receiptVatLabel}</strong>
                        </div>
                        <RecordDetailAmount amount={amount} residual={creditSummary.residual} tone={creditStatus.className}/>
                        <div className="record-detail-badge-row">
                            {income.recurringIncomeId ? <span className="badge recurring-expense-badge">{incomeTypeLabel(income)}</span> : null}
                            <span className={badgeClass(creditStatus.className)}>{creditStatus.icon} {creditStatusLabel}</span>
                            {/*<span className={badgeClass(paymentStyle?.className)}>{paymentStyle?.icon ?? '  •  '} {incomePaymentMethodName}</span>*/}
                            <span className={badgeClass(invoiceStyle.className)}>{invoiceStyle.icon} {tr('inv')} {statusText(income.invoiceStatus, tr)}</span>
                        </div>
                    </aside>
                </section>

                <div className="income-detail-primary-actions" role="group" aria-label={tr('incomeActions')}>
                    <button className="btn btn-lg btn-default" type="button" data-income-edit-id={income.id}
                            aria-label={tr('editIncome2')} title={tr('editIncome2')}>
                        <span className="btn-icon" aria-hidden="true">✎</span>
                        <span className="income-detail-edit-label">{tr('edit')}</span>
                    </button>
                    <button className="btn btn-lg btn-default" type="button" data-income-credit-id={income.id}
                            disabled={creditSummary.residual <= 0}>
                        <span className="btn-icon" aria-hidden="true">€</span>
                        <span className="income-detail-credit-full">{tr('addIncomingPayment')}</span>
                        <span className="income-detail-credit-short">{tr('incomingPayment')}</span>
                    </button>
                    <button className="btn btn-lg btn-default" type="button" data-income-accounting-id={income.id}
                            disabled={!hasWorkspaceRole(current.membership.role, workspaceOperationalRoles) || !income.isFiscal || income.invoiceStatus === 'EMESSA'}>
                        <span className="btn-icon" aria-hidden="true">✓</span> {tr('invoicing')}
                    </button>
                </div>

                <section className="record-detail-status-strip income-detail-overview">
                    <div>
                        <span>{tr('taxableAmount')}</span>
                        <strong>{euro(netAmount, locale)}</strong>
                    </div>
                    <div>
                        <span>{tr('vat')}</span>
                        <strong>{euro(vatAmount, locale)}</strong>
                    </div>
                    <div className="record-detail-payment">
                        {/*<div className="record-detail-payment-icon">{creditStatus.icon}</div>*/}
                        <span>{tr('status')}</span>
                        <strong>{creditStatus.icon} {creditStatusLabel}</strong>
                    </div>
                    <div>
                        <span>{tr('invoice')}</span>
                        <strong>{invoiceStyle.icon} {statusText(income.invoiceStatus, tr)}</strong>
                    </div>
                </section>
                <div className="record-detail-progress" aria-label={tr('received', {v0: Math.min(100, amount ? creditSummary.credited / amount * 100 : 0).toFixed(0)})}>
                    <span style={{width: `${Math.min(100, amount ? creditSummary.credited / amount * 100 : 0)}%`}}/>
                </div>

                {proforma && income.proformaNumber && <section className="record-detail-section income-detail-data-section">
                    <div className="record-detail-section-heading"><h2>{tr('proForma')} {income.proformaNumber}</h2></div>
                    <ProformaSummary summary={proforma}/>
                </section>}
                <section className="record-detail-section income-detail-data-section">
                    <div className="record-detail-section-heading">
                        <div>
                            <div className="info-title-row"><h2>{tr('incomeDetails')}</h2><InfoHint compactOnly title={tr('incomeDetails')}>{tr('channelIncomingPaymentAndPaymentMethod')}</InfoHint></div><p className="muted info-hint-desktop-text">{tr('channelIncomingPaymentAndPaymentMethod')}</p>
                        </div>
                    </div>
                    {!proforma && <div className="record-detail-item record-detail-item-wide">
                        <span>{tr('description')}</span>
                        <strong className="income-description-text">{income.description ?? tr('noDescriptionProvided')}</strong>
                    </div>}
                    <div className="record-detail-status-strip income-detail-data-strip income-detail-order-data">
                        <div className="income-detail-total">
                            <span>{tr('income3')}</span>
                            <strong>{euro(amount, locale)}</strong>
                        </div>
                        <div>
                            <span>{tr('channel')}</span><strong className={salesTone}>{income.salesChannelRef.icon ?? '  •  '} {income.salesChannelRef.name}</strong>
                        </div>
                        <div><span>{tr('orderDate')}</span><strong>{dateLabel(income.orderDate ?? income.creditDate)}</strong></div>
                        <div><span>{tr('dueDate2')}</span><strong>{dateLabel(income.dueDate)}</strong></div>
                        <div><span>{tr('received2')}</span><strong>{euro(creditSummary.credited, locale)}</strong></div>
                        <div><span>{tr('remaining')}</span><strong>{euro(creditSummary.residual, locale)}</strong></div>
                    </div>
                </section>

                <section className="record-detail-section">
                    <div className="record-detail-section-heading">
                        <div><div className="info-title-row"><h2>{tr('incomingPayments')}</h2><InfoHint compactOnly title={tr('incomingPayments')}>{tr('transactionsRecordedForThisIncome')}</InfoHint></div><p className="muted info-hint-desktop-text">{tr('transactionsRecordedForThisIncome')}</p></div>
                        <div className="record-detail-section-heading-actions">
                            <span className="badge hidden-mobile">{tr('recordsCount', {count: income.credits.length})}</span>
                            <button className="btn btn-lg btn-primary" type="button" data-income-credit-id={income.id}>
                                <span className="btn-icon" aria-hidden="true">€</span> {tr('addIncomingPayment')}
                            </button>
                        </div>
                    </div>
                    {income.credits.length ? <div className="app-record-form record-detail-payment-summary-list">
                        {income.credits.map(credit => <article className="payment-row payment-summary-row" key={credit.id}>
                            <div className="payment-summary-primary"><span className="payment-summary-kicker">{tr('paymentReceived')}</span><strong className="payment-summary-amount">{euro(Number(credit.amount), locale)}</strong></div>
                            <div className="payment-summary-date"><span>{tr('dateReceived2')}</span><strong>{compactDateLabel(credit.creditDate)}</strong></div>
                            <div className="payment-summary-meta">
                                <div><span>{tr('method')}</span><strong>{credit.paymentMethod.icon ?? '•'} {credit.paymentMethod.name}</strong></div>
                                <div><span>{tr('bank')}</span><strong>{credit.bank.icon ?? '•'} {credit.bank.name}</strong></div>
                            </div>
                        </article>)}
                    </div> : <p className="muted">{tr('noIncomingPaymentsRecorded')}</p>}
                </section>

                <section className="record-detail-section income-detail-data-section">
                    <div className="record-detail-section-heading">
                        <div>
                            <div className="info-title-row"><h2>{tr('accountingDetails')}</h2><InfoHint compactOnly title={tr('accountingDetails')}>{tr('taxPeriodTaxTreatmentVatAndInvoicing')}</InfoHint></div><p className="muted info-hint-desktop-text">{tr('taxPeriodTaxTreatmentVatAndInvoicing')}</p>
                        </div>
                    </div>
                    <div className="record-detail-status-strip income-detail-data-strip income-detail-accounting">
                        <div>
                            <span>{tr('accounting')}</span><strong>{formatPeriod(income.billingMonth, income.billingYear)}</strong>
                        </div>
                        {/*<div><span>Fiscale</span><strong>{booleanBadge(income.isFiscal)}</strong></div>*/}
                        <div><span>{tr('taxRelated')}</span><strong>{receiptSummary?.mixed ? tr('mixed') : booleanBadgeSimple(income.isFiscal, tr)}</strong></div>
                        <div><span>{tr('vat')}</span><strong>{receiptVatLabel}</strong></div>
                        <div><span>{tr('invoice')}</span><strong>{invoiceStyle.icon} {statusText(income.invoiceStatus, tr)}</strong></div>
                        {/*<div><span>Imponibile</span><strong>{euro(netAmount)}</strong></div>*/}
                        {/*<div><span>Importo IVA</span><strong>{euro(vatAmount)}</strong></div>*/}
                    </div>
                </section>

                {income.notes?.trim() ? <section className="record-detail-section">
                    <div className="record-detail-item record-detail-item-wide">
                        <span>{tr('notes')}</span>
                        <strong className="displayed-notes">{income.notes}</strong>
                    </div>
                </section> : null}

                <section className="record-detail-section">
                    <div className="record-detail-section-heading">
                        <div><div className="info-title-row"><h2>{tr('attachments')}</h2><InfoHint compactOnly title={tr('attachments')}>{tr('invoicesDocumentsAndReceiptsLinkedToThe')}</InfoHint></div><p className="muted info-hint-desktop-text">{tr('invoicesDocumentsAndReceiptsLinkedToThe')}</p></div>
                        <button className="btn btn-lg btn-default" type="button" data-income-attachments-id={income.id}><span className="btn-icon">✎</span> {tr('manageAttachments')}</button>
                    </div>
                    {income.attachments.length ? <div className="record-attachment-panel">
                        {income.attachments.map(attachment => <a className="record-attachment-item" href={`/api/income-attachments/${attachment.id}`} target="_blank" rel="noreferrer" key={attachment.id}>
                            <span className="record-attachment-icon">{attachment.type === 'INVOICE' ? '▤' : attachment.type === 'PAYMENT_RECEIPT' ? '€' : '📄'}</span>
                            <strong>{attachment.originalName}</strong>
                            <span className={`record-attachment-type record-attachment-type-${attachment.type.toLowerCase().replace('_', '-')}`}>
                                {attachment.type === 'INVOICE' ? tr('invoice') : attachment.type === 'PAYMENT_RECEIPT' ? tr('proofOfReceipt') : tr('document')}
                            </span>
                            <small>{attachment.sizeBytes ? `${Math.max(1, Math.round(attachment.sizeBytes / 1024))} KB` : tr('openAttachment')}</small>
                        </a>)}
                    </div> : <p className="muted">{tr('noAttachmentsAdded')}</p>}
                </section>

                {/*<section className="record-detail-section record-detail-section-actions">*/}
                {/*    <details className="record-detail-actions-collapse">*/}
                {/*        <summary><span>Azioni sull’incasso</span><small>Rimuovi, copia o modifica</small></summary>*/}
                {/*        <div className="record-detail-actions-collapse-panel">*/}
                {/*            <DeleteActionButton*/}
                {/*                action={`/api/incomes/${income.id}?returnTo=${encodedReturnTo}`}*/}
                {/*                confirmMessage="Confermi la rimozione dell’incasso? L’operazione non può essere annullata."*/}
                {/*                className="btn btn-lg btn-danger"*/}
                {/*            >*/}
                {/*                🗑 Rimuovi*/}
                {/*            </DeleteActionButton>*/}
                {/*            <button className="btn btn-lg btn-default" type="button" data-income-copy-id={income.id}>⧉ Copia</button>*/}
                {/*            <Link className="btn btn-lg btn-default" href="#" data-income-edit-id={income.id}>✎ Modifica</Link>*/}
                {/*        </div>*/}
                {/*    </details>*/}
                {/*</section>*/}
            </RecordDetailDocument>
        </div>
    </div>;
}
