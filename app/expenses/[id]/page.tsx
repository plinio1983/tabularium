import {statusText, type RecordTranslator} from '@/i18n/record-status';
import {getTranslations, getLocale} from 'next-intl/server';
import {remainingToInvoice} from '@/lib/expense-invoice';
import {expenseTypeLabel} from '@/lib/record-type-label';
import InfoHint from '@/components/InfoHint';
import RecordConversionPage from '@/components/RecordConversionPage';
import RecordDetailDocument from '@/components/RecordDetailDocument';
import RecordDetailAmount from '@/components/RecordDetailAmount';
import {canConvertExpense} from '@/lib/record-conversion';
import BulkExpenseAttachmentsModal from '@/components/BulkExpenseAttachmentsModal';
import DetailActionsBar from '@/components/DetailActionsBar';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {prisma} from '@/lib/prisma';
import RecurringExpenseDetailEditModalController from '@/components/RecurringExpenseDetailEditModalController';
import ExpenseDetailEditModalController from '@/components/ExpenseDetailEditModalController';
import DetailBackButton from '@/components/DetailBackButton';
import ActionFeedbackBanner from '@/components/ActionFeedbackBanner';
import DeleteActionButton from '@/components/DeleteActionButton';
import ExpenseInvoiceEmittedButton from '@/components/ExpenseInvoiceEmittedButton';
import {euro} from '@/lib/money';
import {payrollDetailName} from '@/lib/employees';
import {hasWorkspaceRole, requireWorkspace, workspaceOperationalRoles} from '@/lib/auth';
import {canMarkExpenseInvoiceEmitted} from '@/lib/expense-invoice';
import {orderBanks, orderExpenseCategories, orderPaymentMethods} from '@/lib/workspace-defaults';
import {detailBackHref} from '@/lib/detail-navigation';
import {calendarDayNumber} from '@/lib/company-time';
import {
    badgeClass,
    categoryLabel,
    categoryTone,
    formatPeriod,
    invoiceStatusStyles,
    paymentStatusStyles,
    vatKey,
    vatStyles,
    vatStylesNoText,
    yesNoStyles
} from '@/lib/expense-ui';

function booleanBadge(value: boolean) {
    const item = value ? yesNoStyles.yes : yesNoStyles.no;
    return <span className={badgeClass(item.className)}>{item.icon} {item.label}</span>;
}

function fiscalLabel(value: boolean, tr: RecordTranslator) {
    const item = value ? yesNoStyles.yes : yesNoStyles.no;
    return <div className="">{item.icon} {value ? tr('yes') : tr('no')}</div>;
}

export default async function ExpenseDetailPage({params, searchParams}: {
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
        return formatted.replace(
            /\b([a-zàèéìòù])/,
            (match) => match.toUpperCase()
        );
    }
    function fiscalBadge(value: boolean) {
        const item = value ? yesNoStyles.yes : yesNoStyles.no;
        const label = value ? '✓ ' + tr('taxRelated') : tr('undecl');
        return <span className={badgeClass(item.className)}>{label}</span>;
    }
    const current = await requireWorkspace('/expenses');
    const {id} = await params;
    const query = (await searchParams) ?? {};
    const rawReturnTo = Array.isArray(query.returnTo) ? query.returnTo[0] : query.returnTo;
    const returnTo = detailBackHref(rawReturnTo, `/expenses/${id}`, '/expenses');
    const encodedReturnTo = encodeURIComponent(returnTo);
    const currentDetailReturnTo = `/expenses/${id}?returnTo=${encodedReturnTo}`;
    const encodedCurrentDetailReturnTo = encodeURIComponent(currentDetailReturnTo);
    const [expense, categories, banks, paymentMethods, suppliers, employees] = await Promise.all([
        prisma.expense.findFirst({
            where: {id: Number(id), workspaceId: current.workspace.id, companyId: current.company.id},
            include: {
                category: true,
                supplier: true,
                employee: true,
                payments: {include: {bank: true, paymentMethod: true}, orderBy: {id: 'asc'}},
                attachments: true
            }
        }),
        prisma.expenseCategory.findMany({where: {workspaceId: current.workspace.id}, orderBy: {id: 'asc'}}),
        prisma.bank.findMany({where: {workspaceId: current.workspace.id}}),
        prisma.paymentMethod.findMany({where: {workspaceId: current.workspace.id}}),
        prisma.supplier.findMany({
            where: {workspaceId: current.workspace.id},
            orderBy: {businessName: 'asc'},
            take: 100
        }),
        prisma.employee.findMany({
            where: {workspaceId: current.workspace.id, companyId: current.company.id},
            orderBy: [{lastName: 'asc'}, {firstName: 'asc'}]
        })
    ]);

    if (!expense) notFound();

    const conversionUnavailableReason = !hasWorkspaceRole(current.membership.role, workspaceOperationalRoles)
        ? tr('youDoNotHavePermissionToConvert')
        : !canConvertExpense(expense)
            ? tr('vatSettlementExpensesCannotBeConverted')
            : null;

    const orderedBanks = orderBanks(banks);
    const expensePaymentMethods = orderPaymentMethods(paymentMethods, 'EXPENSE');

    const orderedCategories = orderExpenseCategories(categories);

    const amount = Number(expense.amount.toString());
    const isVatSettlement = expense.expenseType === 'VAT_SETTLEMENT';
    const isTaxContribution = expense.expenseType === 'TAX_CONTRIBUTION';
    const isPayroll = expense.expenseType === 'PAYROLL';
    const supplierName = payrollDetailName(expense, employees) ?? expense.supplier?.businessName ?? expense.merchant;
    const isNoVatExpense = isVatSettlement || isTaxContribution || isPayroll;
    const paid = expense.payments.reduce((sum, payment) => sum + Number(payment.amount.toString()), 0);
    const residual = Math.max(0, amount - paid);
    const categoryClassName = categoryTone(expense.category);
    const paymentStyle = paymentStatusStyles[expense.paymentStatus] ?? paymentStatusStyles.DA_PAGARE;
    const invoiceStyle = invoiceStatusStyles[expense.invoiceStatus] ?? invoiceStatusStyles.IN_ATTESA;
    const vatStyle = vatStylesNoText[vatKey(expense.vatRate)] ?? vatStyles['22'];
    const vatRate = Number(expense.vatRate.toString());
    const paidVat = isVatSettlement ? Math.min(amount, paid) : (vatRate ? Math.min(amount, paid) * (vatRate / (100 + vatRate)) : 0);
    const dueDate = expense.dueDate ? new Date(expense.dueDate) : null;
    const dueDay = dueDate ? calendarDayNumber(dueDate, current.company.timeZone, true) : null;
    const todayDay = calendarDayNumber(new Date(), current.company.timeZone);
    const isOverdue = residual > 0 && dueDay !== null && todayDay !== null && dueDay < todayDay;
    const heroStatus = isOverdue ? paymentStatusStyles.SCADUTO : paymentStyle;
    const paymentHeroLabel = `${heroStatus.icon} ${statusText(isOverdue ? 'SCADUTO' : expense.paymentStatus, tr)}`;
    const paidPercent = amount > 0 ? Math.min((paid / amount) * 100, 100) : 0;
    const flashMessages = {
        savedMessages: {
            created: tr('expenseCreated'),
            updated: tr('expenseUpdated'),
            recurrence_updated: tr('recurrenceUpdated'),
            invoice_emitted: tr('invoiceMarkedAsIssued'),
            deleted: tr('expenseRemoved')
        },
        errorMessages: {
            invalid: tr('checkTheExpenseFields'),
            invoice_not_eligible: tr('theCurrentExpenseStatusPreventsMarkingThe'),
            invalid_attachment: tr('invalidAttachmentUsePdfJpgPngWebp'),
            supplier_not_found: tr('supplierNotFoundUseNewInThe'),
            not_found: tr('expenseNotFound'),
            in_use: tr('thisExpenseIsLinkedToOtherTransactions')
        }
    };

    const recurringExpenseId = hasWorkspaceRole(current.membership.role, workspaceOperationalRoles)
        ? expense.recurringExpenseId : null;
    const editOptions = {
        categories: orderedCategories.map(c => ({
            id: c.id,
            code: c.code,
            name: c.name,
            icon: c.icon,
            isVatSettlementDefault: c.id === current.workspace.vatSettlementCategoryId
        })),
        banks: orderedBanks.map(b => ({
            id: b.id,
            name: b.name,
            icon: b.icon,
            isFallback: b.isFallback,
            isPrimary: b.id === current.company.primaryBankId
        })),
        paymentMethods: expensePaymentMethods.map(method => ({
            id: method.id,
            name: method.name,
            icon: method.icon,
            kind: method.kind,
            isFallback: method.isFallback,
            systemRole: method.systemRole,
            isExpenseDefault: method.isExpenseDefault,
            cashRegisterDefaultBankId: method.cashRegisterDefaultBankId
        })),
        suppliers: suppliers.map(s => ({
            id: s.id,
            businessName: s.businessName,
            alias: s.alias,
            email: s.email,
            vatNumber: s.vatNumber,
            iban: s.iban,
            pec: s.pec,
            taxCodeSdi: s.taxCodeSdi,
            internalNotes: s.internalNotes,
            defaultExpenseCategoryId: s.defaultExpenseCategoryId,
            defaultVatRate: s.defaultVatRate?.toString() ?? null,
            systemRole: s.systemRole
        })),
        employees: employees.map(employee => ({
            id: employee.id,
            firstName: employee.firstName,
            lastName: employee.lastName,
            employeeCode: employee.employeeCode,
            status: employee.status
        })),
        returnTo: currentDetailReturnTo,
    };

    return <div className="grid record-detail-page expense-detail-page">
        {query.convert === '1' && !conversionUnavailableReason ?
            <RecordConversionPage kind="expenses" id={expense.id} returnHref={currentDetailReturnTo}/> : null}
        <ExpenseDetailEditModalController {...editOptions}/>
        {recurringExpenseId ? <RecurringExpenseDetailEditModalController {...editOptions}/> : null}
        <ActionFeedbackBanner
            searchParams={query}
            savedMessages={flashMessages.savedMessages}
            errorMessages={flashMessages.errorMessages}
            defaultSavedMessage={tr('operationCompleted')}
            defaultErrorMessage={tr('unableToCompleteTheOperation')}
        />

        <div className="record-detail-shell">
            <RecordDetailDocument className="record-detail-document" actionsInsideOnMobile actions={
                                                                                                <div
                                                                                                   className="record-detail-action-row record-detail-responsive-actions">
                                                                                                   <div
                                                                                                       className="left-side">
                                                                                                       <DetailBackButton
                                                                                                           href={returnTo}/>
                                                                                                   </div>
                                                                                                   <div
                                                                                                       className="right-side">
                                                                                                       <DetailActionsBar
                                                                                                           primary={<>
                                                                                                               <button
                                                                                                                   className="btn btn-lg btn-option"
                                                                                                                   type="button"
                                                                                                                   data-expense-detail-edit-id={expense.id}>
                                                                                                                   <span
                                                                                                                       className="btn-icon">✎</span> {tr('edit')}
                                                                                                               </button>
                                                                                                               <button
                                                                                                                   className="btn btn-lg btn-option"
                                                                                                                   type="button"
                                                                                                                   data-expense-detail-copy-id={expense.id}
                                                                                                                   data-expense-copy-id={expense.id}>
                                                                                                                   <span
                                                                                                                       className="btn-icon">⧉</span>
                                                                                                                   {tr('copy')}
                                                                                                               </button>
                                                                                                               <button
                                                                                                                   className="btn btn-lg btn-option detail-action-primary"
                                                                                                                   type="button"
                                                                                                                   data-expense-detail-payment-id={expense.id}
                                                                                                                   disabled={residual <= 0}>
                                                                                                                   <span
                                                                                                                       className="btn-icon">€</span> {tr('addPayment')}
                                                                                                               </button>
                                                                                                           </>}
                                                                                                           secondary={<>
                                                                                                               {recurringExpenseId ? <button className="btn btn-lg btn-option" type="button"
                                                                                                                   data-recurring-expense-detail-edit-id={recurringExpenseId}>
                                                                                                                   <span className="btn-icon" aria-hidden="true">↻</span> {tr('editRecurrence')}
                                                                                                               </button> : null}
                                                                                                               {conversionUnavailableReason ?
                                                                                                                   <div>
                                                                                                                       <button
                                                                                                                           className="btn btn-lg btn-option"
                                                                                                                           type="button"
                                                                                                                           disabled
                                                                                                                           aria-describedby="expense-conversion-unavailable">
                                                                                                                           <span
                                                                                                                               className="btn-icon">⇄</span> {tr('convertType')}
                                                                                                                       </button>
                                                                                                                   </div> :
                                                                                                                   <Link
                                                                                                                       className="btn btn-lg btn-option"
                                                                                                                       href={`${currentDetailReturnTo}&convert=1`}
                                                                                                                       scroll={false}
                                                                                                                       aria-haspopup="dialog"><span
                                                                                                                       className="btn-icon">⇄</span>
                                                                                                                       {tr('convertType')}</Link>}
                                                                                                               {hasWorkspaceRole(current.membership.role, workspaceOperationalRoles) && canMarkExpenseInvoiceEmitted(expense) ?
                                                                                                                   <form
                                                                                                                       action={'/api/expenses/' + expense.id + '?returnTo=' + encodedCurrentDetailReturnTo}
                                                                                                                       method="post">
                                                                                                                       <input
                                                                                                                           type="hidden"
                                                                                                                           name="_action"
                                                                                                                           value="invoice_emitted"/>
                                                                                                                       <button
                                                                                                                           className="btn btn-lg btn-option"
                                                                                                                           data-expense-accounting-id={expense.id}
                                                                                                                           type="submit">
                                                                                                                           <span
                                                                                                                               className="btn-icon">✓</span> {tr('invoiceIssued')}
                                                                                                                       </button>
                                                                                                                   </form> : null}
                                                                                                               <button
                                                                                                                   className="btn btn-lg btn-option"
                                                                                                                   type="button"
                                                                                                                   data-expense-detail-attachments-id={expense.id}>
                                                                                                                   <span
                                                                                                                       className="btn-icon">📎</span> {tr('editAttachments')}
                                                                                                               </button>
                                                                                                               <BulkExpenseAttachmentsModal
                                                                                                                   formId="expense-detail-download"
                                                                                                                   recordIds={[expense.id]}
                                                                                                                   disabled={!expense.attachments.length}/>
                                                                                                               <DeleteActionButton
                                                                                                                   action={'/api/expenses/' + expense.id}
                                                                                                                   confirmMessage={tr('removeThisExpenseThisActionCannotBe')}
                                                                                                                   className="btn btn-lg btn-option detail-actions-delete"><span
                                                                                                                   className="btn-icon">🗑</span>
                                                                                                                   {tr('delete')}</DeleteActionButton>
                                                                                                           </>}
                                                                                                       />
                                                                                                   </div>
                                                                                               </div>
                                                                                           }>
                <section className="record-detail-hero">
                    <div>
                        <div className="record-detail-title-block">
                            <p className="record-detail-kicker">
                                <span>{tr('expense')}{expense.id}</span>
                                <span
                                    className={isVatSettlement ? 'badge vat-settlement-expense-badge' : isTaxContribution || isPayroll ? 'badge tone-neutral' : expense.isRecurring ? 'badge recurring-expense-badge' : 'badge single-expense-badge'}>{expense.isRecurring || expense.recurringExpenseId ? expenseTypeLabel(expense) : isVatSettlement ? tr('vatSettlement') : isTaxContribution ? tr('taxesAndContributions') : isPayroll ? tr('salary') : expenseTypeLabel(expense)}</span>
                            </p>
                            <div className="expense-detail-title">
                                <strong>{expense.description}</strong>
                            </div>
                            <div className="record-detail-meta-line">
                                <span>{expense.category ? categoryLabel(expense.category, expense.category.name) : tr('uncategorised')}</span>
                                <strong className="text-accent">{isPayroll && expense.employeeId ? <Link
                                    href={`/employees/${expense.employeeId}?returnTo=${encodedCurrentDetailReturnTo}`}>{supplierName}</Link> : expense.supplierId ?
                                    <Link
                                        href={`/suppliers/${expense.supplierId}?returnTo=${encodedCurrentDetailReturnTo}`}>{supplierName}</Link> : supplierName}
                                </strong>
                                {/*<strong>{fiscalBadge(expense.isDeclared)}</strong>*/}
                            </div>
                        </div>
                    </div>

                    <aside className="record-detail-amount-panel">
                        <RecordDetailAmount amount={amount} residual={residual} tone={heroStatus.className}/>
                        <div className="record-detail-amount-panel-header-row">
                            <span
                                className="record-detail-amount-panel-header">{isVatSettlement ? tr('fullAmountIsVat') : isTaxContribution ? tr('paymentAmount') : isPayroll ? tr('netAmountPayable') : tr('vatIncluded')} </span>
                            {!isNoVatExpense ?
                                <span className={badgeClass(vatStyle.className)}>{vatStyle.label.replace('IVA', tr('vat'))}</span> : null}
                        </div>
                        <div className="record-detail-badge-row">
              <span className={badgeClass(heroStatus.className)}>
                {paymentHeroLabel}
              </span>
                            {!isNoVatExpense ? <span
                                className={badgeClass(invoiceStyle.className)}>{invoiceStyle.icon} {tr('inv')} {statusText(expense.invoiceStatus, tr)}</span> : null}
                        </div>
                    </aside>
                </section>

                <div className="expense-detail-mobile-primary-actions" role="group" aria-label={tr('expenseActions')}>
                    <button className="btn btn-lg btn-primary expense-detail-mobile-edit" type="button"
                            data-expense-detail-edit-id={expense.id} aria-label={tr('editExpense')} title={tr('editExpense')}>
                        <span className="btn-icon" aria-hidden="true">✎</span><span
                        className="expense-detail-edit-label">{tr('edit')}</span>
                    </button>
                    {expense.invoiceStatus !== 'NON_PREVISTA' ? <ExpenseInvoiceEmittedButton expenseId={expense.id}
                        action={`/api/expenses/${expense.id}?returnTo=${encodedCurrentDetailReturnTo}`}
                        label={tr('invoicing')}
                        disabled={!hasWorkspaceRole(current.membership.role, workspaceOperationalRoles) || !canMarkExpenseInvoiceEmitted(expense)}/> : null}
                    <button className="btn btn-lg btn-default" type="button"
                            data-expense-detail-payment-id={expense.id} disabled={residual <= 0}>
                        <span className="btn-icon" aria-hidden="true">€</span>
                        <span className="expense-detail-payment-label-full">{tr('addPayment')}</span>
                        <span className="expense-detail-payment-label-short">{tr('payment')}</span>
                    </button>
                </div>
                <section className="record-detail-status-strip expense-detail-overview">
                    <div>
                        <span>{tr('paid')}</span>
                        <strong>{euro(paid, locale)}</strong>
                    </div>
                    <div>
                        <span>{tr('remaining')}</span>
                        <strong className={residual > 0 ? 'text-warning' : 'text-ok'}>{euro(residual, locale)}</strong>
                    </div>
                    <div className="record-detail-payment span-2">
                        {/*<div className="record-detail-payment-icon">{paymentStyle.icon}</div>*/}
                        <span>{tr('paymentStatus')}</span>
                        {/*<strong className={badgeClass(isOverdue ? paymentStatusStyles.SCADUTO.className : paymentStyle.className)}>{/*{paymentHeroLabel}}</strong>*/}
                        <strong>{paymentStyle.icon} {statusText(expense.paymentStatus, tr)}</strong>
                    </div>
                </section>
                <div className="record-detail-progress"
                     aria-label={tr('paid2', {v0: paidPercent.toFixed(0)})}>
                    <span style={{width: `${paidPercent}%`}}/>
                </div>
                <section className="record-detail-status-strip expense-detail-data">
                    <div>
                        <span>{isPayroll ? tr('endOfWorkPeriod') : isVatSettlement ? tr('dateReceived') : tr('referenceDate')}</span>
                        <strong>{dateLabel(expense.receivedDate)}</strong>
                    </div>
                    <div>
                        <span>{tr('dueDate')}</span>
                        <strong>{dateLabel(expense.dueDate)}</strong>
                    </div>
                    {!isNoVatExpense ? <div>
                        <span>{tr('invoiceStatus')}</span>
                        <strong>{invoiceStyle.icon} {statusText(expense.invoiceStatus, tr)}</strong>
                        {/*{hasWorkspaceRole(current.membership.role, workspaceOperationalRoles) && canMarkExpenseInvoiceEmitted(expense)*/}
                        {/*    ? <ExpenseInvoiceEmittedButton*/}
                        {/*        action={`/api/expenses/${expense.id}?returnTo=${encodedCurrentDetailReturnTo}`}/>*/}
                        {/*    : null}*/}
                    </div> : null}
                    {!isNoVatExpense && expense.isDeclared && expense.invoiceStatus === 'PARZIALE' && <>
                        <div><span>{tr('invoiced')}</span><strong>{expense.invoicedAmount == null ? tr('amountUnspecified') : euro(Number(expense.invoicedAmount), locale)}</strong></div>
                        <div><span>{tr('toInvoice')}</span><strong>{expense.invoicedAmount == null ? '—' : euro(remainingToInvoice(amount, Number(expense.invoicedAmount)), locale)}</strong></div>
                    </>}
                    <div>
                        <span>{tr('accountingPeriod')}</span>
                        <strong>{formatPeriod(expense.month, expense.year, locale)}</strong>
                    </div>
                    {!isNoVatExpense ? <div>
                        <span>{tr('taxRelated')}</span>
                        <strong>{fiscalLabel(expense.isDeclared, tr)}</strong>
                    </div> : null}
                    {isTaxContribution || isPayroll ? <div>
                        <span>{tr('taxableProfit')}</span>
                        <strong>{expense.affectsFiscalProfit ? tr('included') : tr('excluded')}</strong>
                    </div> : null}
                    <div>
                        <span>{tr('vat')}</span>
                        <strong>{isVatSettlement ? euro(paidVat, locale) : isTaxContribution || isPayroll ? tr('notApplicable') : vatStyle.label.replace('IVA', tr('vat'))}</strong>
                    </div>
                    <div>
                        <span>{isPayroll ? tr('employee') : tr('supplier')}</span>
                        <strong className="">{isPayroll && expense.employeeId ? <Link
                            href={`/employees/${expense.employeeId}?returnTo=${encodedCurrentDetailReturnTo}`}>{supplierName}</Link> : expense.supplierId ?
                            <Link
                                href={`/suppliers/${expense.supplierId}?returnTo=${encodedCurrentDetailReturnTo}`}>{supplierName}</Link> : supplierName}</strong>
                    </div>
                    {isPayroll ? <>
                        <div>
                            <span>{tr('workPeriod')}</span><strong>{expense.payrollPeriodStart && expense.payrollPeriodEnd ? `${dateLabel(expense.payrollPeriodStart)} – ${dateLabel(expense.payrollPeriodEnd)}` : tr('notSpecified')}</strong>
                        </div>
                        <div>
                            <span>{tr('netPay')}</span><strong>{euro(expense.payrollNetAmount?.toString() ?? '0', locale)}</strong>
                        </div>
                        <div>
                            <span>{tr('extraPay')}</span><strong>{euro(expense.payrollExtraCompensation?.toString() ?? '0', locale)}</strong>
                        </div>
                        <div>
                            <span>{tr('grossPayForInformation')}</span><strong>{expense.payrollGrossAmount != null ? euro(expense.payrollGrossAmount.toString(), locale) : tr('notSpecified')}</strong>
                        </div>
                        <div>
                            <span>{tr('employerCostForInformation')}</span><strong>{expense.payrollEmployerCost != null ? euro(expense.payrollEmployerCost.toString(), locale) : tr('notSpecified')}</strong>
                        </div>
                    </> : null}
                    <div className="expense-detail-description-row">
                        <span>{tr('description')}</span>
                        <strong className="">{expense.description ?? tr('expenseWithoutDescription')}</strong>
                    </div>

                    {/*<div>*/}
                    {/*  <span>IVA versata</span>*/}
                    {/*  <strong>{euro(paidVat)}</strong>*/}
                    {/*</div>*/}
                </section>

                <section className="record-detail-section">
                    <div className="record-detail-section-heading">
                        <div>
                            <h2>{tr('payments')}</h2>
                            <p>{expense.payments.length ? tr('transactionsRecordedForThisExpense') : tr('noTransactionsRecorded')}</p>
                        </div>
                        <div className="record-detail-section-heading-actions">
                            <span className="badge hidden-mobile">{tr('recordsCount', {count: expense.payments.length})}</span>
                            <button className="btn btn-lg btn-primary expense-payment-add-desktop" type="button"
                                    data-expense-detail-payment-id={expense.id}>
                                <span className="btn-icon" aria-hidden="true">€</span> {tr('addPayment')}
                            </button>
                            <button className="btn btn-lg btn-circle btn-primary expense-payment-add-mobile" type="button"
                                    data-expense-detail-payment-id={expense.id} aria-label={tr('addPayment')} title={tr('addPayment')}>
                                <span className="btn-icon btn-icon-add" aria-hidden="true">＋</span>
                            </button>
                        </div>
                    </div>
                    {expense.payments.length ? <div className="app-record-form record-detail-payment-summary-list">
                        {expense.payments.map(payment => <article className="payment-row payment-summary-row"
                                                                  key={payment.id}>
                            <div className="payment-summary-primary">
                                <span className="payment-summary-kicker">{tr('paymentMade')}</span>
                                <strong className="payment-summary-amount">{euro(payment.amount.toString(), locale)}</strong>
                            </div>
                            <div className="payment-summary-date">
                                <span>{tr('paymentDate')}</span>
                                <strong>{dateLabel(payment.paymentDate)}</strong>
                            </div>
                            <div className="payment-summary-meta">
                                <div>
                                    <span>{tr('method')}</span>
                                    <strong>{payment.paymentMethod.icon ?? '•'} {payment.paymentMethod.name}</strong>
                                </div>
                                <div>
                                    <span>{tr('bank')}</span>
                                    <strong>{payment.bank ? `${payment.bank.icon ?? '•'} ${payment.bank.name}` : tr('notSet')}</strong>
                                </div>
                            </div>
                            <div className="payment-row-actions">
                                <button className="btn btn-lg btn-default" type="button"
                                        data-expense-id={expense.id}
                                        data-expense-detail-payment-edit-id={payment.id}>
                                    <span className="btn-icon">✎</span> {tr('edit')}
                                </button>
                                <DeleteActionButton
                                    action={`/api/expenses/${expense.id}/payments/${payment.id}`}
                                    confirmMessage={tr('deleteThisPayment')}
                                    ariaLabel={tr('deletePaymentOf', {v0: euro(payment.amount.toString(), locale)})}
                                    className="btn btn-lg btn-danger"
                                ><span className="btn-icon">🗑️</span> {tr('delete')}</DeleteActionButton>
                            </div>
                        </article>)}
                    </div> : <div className="record-empty-state">{tr('noPaymentsRecorded')}</div>}

                </section>

                {expense.notes?.trim() ? <section className="record-detail-section">
                    <div className="record-detail-section-heading">
                        <div className="flex-grow">
                            <div className="info-title-row"><h2>{tr('otherInformation')}</h2><InfoHint compactOnly
                                                                                                 title={tr('otherInformation')}>{tr('otherExpenseDetails')}</InfoHint></div>
                            <p className="muted info-hint-desktop-text">{tr('otherExpenseDetails')}</p>
                        </div>
                    </div>
                    <div className="">
                        <div className="record-detail-item record-detail-item-wide">
                            <span>{tr('notes')}</span>
                            <strong className="displayed-notes">{expense.notes}</strong>
                        </div>
                    </div>
                </section> : null}

                <section className="record-detail-section">
                    <div className="record-detail-section-heading">
                        <div>
                            <h2>{tr('attachments')}</h2>
                            <p>{expense.attachments.length ? tr('documentsLinkedToTheExpense') : tr('noDocumentsUploaded')}</p>
                        </div>
                        <div className="record-detail-section-heading-actions">
                            <span className="badge">{expense.attachments.length}</span>
                            <button className="btn btn-lg btn-default" type="button"
                                    data-expense-detail-attachments-id={expense.id}>
                                <span className="btn-icon">✎</span> {tr('edit')}
                            </button>
                        </div>
                    </div>
                    {expense.attachments.length ? <div className="record-attachment-panel">
                        {expense.attachments.map(attachment => <a className="record-attachment-item" key={attachment.id}
                                                                  href={`/api/attachments/${attachment.id}`}
                                                                  target="_blank" rel="noreferrer">
                            <span>📎</span>
                            <strong>{attachment.originalName}</strong>
                            <span
                                className={`record-attachment-type record-attachment-type-${attachment.type.toLowerCase().replace('_', '-')}`}>{attachment.type === 'INVOICE' ? tr('invoice') : attachment.type === 'PAYMENT_RECEIPT' ? tr('paymentReceipt') : tr('document')}</span>
                            <small>{attachment.sizeBytes ? `${Math.round(attachment.sizeBytes / 1024)} KB` : ''}</small>
                        </a>)}
                    </div> : <div className="record-empty-state">{tr('noAttachmentsUploaded')}</div>}
                </section>

                {/*<section className="record-detail-section record-detail-section-actions">*/}
                {/*  <details className="record-detail-actions-collapse">*/}
                {/*    <summary><span>Azioni sulla spesa</span><small>Rimuovi, copia o modifica</small></summary>*/}
                {/*    <div className="record-detail-actions-collapse-panel">*/}
                {/*      <DeleteActionButton*/}
                {/*          action={`/api/expenses/${expense.id}?returnTo=${encodedReturnTo}`}*/}
                {/*          confirmMessage="Confermi la rimozione della spesa? L’operazione non può essere annullata."*/}
                {/*          className="btn btn-lg btn-danger">*/}
                {/*        🗑 Rimuovi*/}
                {/*      </DeleteActionButton>*/}
                {/*      <button className="btn btn-lg btn-default" type="button" data-expense-detail-copy-id={expense.id} data-expense-copy-id={expense.id}>⧉ Copia</button>*/}
                {/*      <Link className="btn btn-lg btn-default" href="#" data-expense-detail-edit-id={expense.id}>✎ Modifica</Link>*/}
                {/*    </div>*/}
                {/*  </details>*/}
                {/*</section>*/}

            </RecordDetailDocument>
        </div>
    </div>;
}
