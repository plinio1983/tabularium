import {getTranslations, getLocale} from 'next-intl/server';
import InfoHint from '@/components/InfoHint';
import MobileRecordViews, {MobileRecordCloseButton} from '@/components/MobileRecordViews';
import {weekdayLabel} from '@/lib/recurring-cadence';
import RecurringDetailActionsMenu from '@/components/RecurringDetailActionsMenu';
import RecurringStateProvider from '@/components/RecurringStateProvider';
import RecurringStateToggle from '@/components/RecurringStateToggle';
import RecurringDetailState from '@/components/RecurringDetailState';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {prisma} from '@/lib/prisma';
import RecurringExpenseDetailEditModalController from '@/components/RecurringExpenseDetailEditModalController';
import DetailBackButton from '@/components/DetailBackButton';
import ActionFeedbackBanner from '@/components/ActionFeedbackBanner';
import DeleteActionButton from '@/components/DeleteActionButton';
import ExpensesList from '@/components/ExpensesList';
import {euro} from '@/lib/money';
import {payrollDetailName} from '@/lib/employees';
import {requireWorkspace} from '@/lib/auth';
import {orderBanks, orderExpenseCategories, orderPaymentMethods} from '@/lib/workspace-defaults';
import {stripFlashParams} from '@/lib/flash';
import {badgeClass, categoryLabel, categoryTone, vatKey, vatStyles, yesNoStyles} from '@/lib/expense-ui';

function booleanBadge(value: boolean) {
    const item = value ? yesNoStyles.yes : yesNoStyles.no;
    return <span className={badgeClass(item.className)}>{item.icon} {item.label}</span>;
}

export default async function RecurringExpenseDetailPage({params, searchParams}: {
    params: Promise<{ id: string }>;
    searchParams?: Promise<Record<string, string | string[] | undefined>>
}) {
    const tr = await getTranslations('records');
    const locale = await getLocale();
    const cadenceLabels: Record<string, string> = {
        WEEKLY: tr('weekly'), MONTHLY: tr('monthly'),
        EVERY_2_MONTHS: tr('every2Months'),
        EVERY_3_MONTHS: tr('every3Months'),
        EVERY_6_MONTHS: tr('every6Months'),
        YEARLY: tr('yearly'),
        EVERY_2_YEARS: tr('every2Years')
    };
    const billingLabels: Record<string, string> = {
        SAME_MONTH: tr('sameMonth'),
        NEXT_MONTH: tr('nextMonth'),
        CUSTOM_MONTH: tr('specifiedMonth')
    };
    const generationTimingLabels: Record<string, string> = {
        FIRST_OF_MONTH: tr('firstOfTheMonth'),
        DAYS_7_BEFORE: tr('label7DaysBeforeDueDate'),
        DAYS_10_BEFORE: tr('label10DaysBeforeDueDate'),
        DAYS_15_BEFORE: tr('label15DaysBeforeDueDate'),
        DAYS_30_BEFORE: tr('label30DaysBeforeDueDate'),
        ON_DUE_DATE: tr('onTheDueDate')
    };
    const expenseTypeLabels: Record<string, string> = {
        STANDARD: tr('oneOff'),
        TAX_CONTRIBUTION: tr('taxesAndContributions'),
        PAYROLL: tr('salary')
    };
    const months = ['', tr('january'), tr('february'), tr('march'), tr('april'), tr('may'), tr('june'), tr('july'), tr('august'), tr('september'), tr('october'), tr('november'), tr('december')];
    function dateLabel(value?: Date | null) {
        if (!value) return '-';
        const formatted = new Intl.DateTimeFormat(locale, {
            day: 'numeric',
            month: 'long',
            year: 'numeric'
        }).format(value);
        return formatted.replace(/\b([a-zàèéìòù])/, match => match.toUpperCase());
    }
    function dueLabel(item: { cadence?: string; dueDay?: number | null; dueMonth?: number | null }) {
        if (item.cadence === 'WEEKLY') return weekdayLabel(item.dueDay, locale);
        if (item.dueMonth) return `${item.dueDay ?? '-'} ${months[item.dueMonth] ?? ''}`;
        if (item.dueDay) return tr('day', {v0: item.dueDay});
        return '-';
    }
    function billingLabel(item: { billingPeriodMode: string; billingMonth?: number | null }) {
        return `${billingLabels[item.billingPeriodMode] ?? item.billingPeriodMode}${item.billingMonth ? ` · ${months[item.billingMonth]}` : ''}`;
    }
    const current = await requireWorkspace('/recurring-expenses');
    const {id} = await params;
    const query = (await searchParams) ?? {};
    const rawReturnTo = Array.isArray(query.returnTo) ? query.returnTo[0] : query.returnTo;
    const returnTo = rawReturnTo && rawReturnTo.startsWith('/') ? stripFlashParams(rawReturnTo) : '/recurring-expenses';
    const currentDetailReturnTo = `/recurring-expenses/${id}?returnTo=${encodeURIComponent(returnTo)}`;
    const encodedCurrentDetailReturnTo = encodeURIComponent(currentDetailReturnTo);

    const [item, categories, banks, paymentMethods, suppliers, employees] = await Promise.all([
        prisma.recurringExpense.findFirst({
            where: {id: Number(id), workspaceId: current.workspace.id, companyId: current.company.id},
            include: {
                supplier: true,
                taxAuthority: true,
                employee: true,
                category: true,
                bank: true,
                paymentMethod: true,
                generatedExpenses: {
                    where: {companyId: current.company.id},
                    include: {
                        category: true,
                        supplier: true,
                        payments: {include: {paymentMethod: true}, orderBy: {id: 'asc'}}
                    },
                    orderBy: [{year: 'desc'}, {month: 'desc'}, {receivedDate: 'desc'}],
                    take: 24
                }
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

    if (!item || item.workspaceId !== current.workspace.id) notFound();

    const categoryClassName = categoryTone(item.category);
    const vatStyle = vatStyles[vatKey(item.vatRate)] ?? vatStyles['22'];
    const generatedTotal = item.generatedExpenses.reduce((sum, expense) => sum + Number(expense.amount.toString()), 0);
    const merchant = payrollDetailName(item, employees) || item.supplier?.businessName || item.merchant;
    const expenseTypeLabel = expenseTypeLabels[item.expenseType] ?? tr('oneOff');
    const orderedCategories = orderExpenseCategories(categories);
    const orderedBanks = orderBanks(banks);
    const expensePaymentMethods = orderPaymentMethods(paymentMethods, 'EXPENSE');
    const paymentChannelName = item.paymentMethod?.name;
    const recurringDetailHref = `/recurring-expenses/${item.id}`;
    const encodedRecurringDetailHref = encodeURIComponent(`${recurringDetailHref}?${new URLSearchParams({returnTo, mobileList: '1'})}`);
    const flashMessages = {
        savedMessages: {
            created: tr('recurringExpenseCreated'),
            updated: tr('recurringExpenseUpdated'),
            deleted: tr('recurringExpenseRemoved')
        },
        errorMessages: {
            invalid: tr('checkTheRecurringExpenseDetails'),
            supplier_not_found: tr('supplierNotFoundUseNewInThe2'),
            not_found: tr('recurringExpenseNotFound'),
            in_use: tr('thisRecurringExpenseIsLinkedToOther')
        }
    };

    return <RecurringStateProvider><div className="grid record-detail-page recurring-record-detail-page recurring-expense-detail-page">
        <RecurringExpenseDetailEditModalController
            categories={categories.map(category => ({
                id: category.id,
                code: category.code,
                name: category.name,
                icon: category.icon
            }))}
            banks={orderedBanks.map(bank => ({
                id: bank.id,
                name: bank.name,
                icon: bank.icon,
                isFallback: bank.isFallback,
                isPrimary: bank.id === current.company.primaryBankId
            }))}
            paymentMethods={expensePaymentMethods.map(method => ({
                id: method.id,
                name: method.name,
                icon: method.icon,
                kind: method.kind,
                isFallback: method.isFallback
            }))}
            suppliers={suppliers.map(supplier => ({
                id: supplier.id,
                businessName: supplier.businessName,
                alias: supplier.alias,
                email: supplier.email,
                vatNumber: supplier.vatNumber,
                iban: supplier.iban,
                pec: supplier.pec,
                taxCodeSdi: supplier.taxCodeSdi,
                internalNotes: supplier.internalNotes,
                defaultExpenseCategoryId: supplier.defaultExpenseCategoryId,
                defaultVatRate: supplier.defaultVatRate?.toString() ?? null
            }))}
            employees={employees.map(employee => ({
                id: employee.id,
                firstName: employee.firstName,
                lastName: employee.lastName,
                employeeCode: employee.employeeCode,
                status: employee.status
            }))}
            returnTo={currentDetailReturnTo}
        />
        <ActionFeedbackBanner
            searchParams={query}
            savedMessages={flashMessages.savedMessages}
            errorMessages={flashMessages.errorMessages}
            defaultSavedMessage={tr('operationCompleted')}
            defaultErrorMessage={tr('unableToCompleteTheOperation')}
        />

        <div className="record-detail-shell">
            <article className="record-detail-document recurring-detail-document">
            <div className="record-detail-action-row hidden-sm-up">
                <div className="left-side">
                    <DetailBackButton href={returnTo}/>
                </div>
                <div className="right-side">
                    <RecurringStateToggle kind="expense" id={item.id} active={item.isActive} archived={Boolean(item.archivedAt)} returnTo={encodedCurrentDetailReturnTo}/>
                    <RecurringDetailActionsMenu>
                        <summary className="btn btn-lg btn-default btn-ghost" aria-label={tr('recurringExpenseActions')} title={tr('recurringExpenseActions')}>
                            <span className="btn-icon"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg></span>
                        </summary>
                        <div className="recurring-detail-actions-panel">
                            <button className="btn btn-lg btn-option" type="button" data-recurring-expense-detail-edit-id={item.id}>
                                <span className="btn-icon">✎</span> {tr('edit')}
                            </button>
                            <DeleteActionButton
                                action={`/api/recurring-expenses/${item.id}?returnTo=${encodeURIComponent(returnTo)}`}
                                confirmMessage={tr('removeThisRecurringExpenseThisActionCannot')}
                                className="btn btn-lg btn-danger"><span className="btn-icon">🗑</span> {tr('delete')}
                            </DeleteActionButton>
                        </div>
                    </RecurringDetailActionsMenu>
                    <div className="recurring-detail-actions-inline">
                            <button className="btn btn-lg btn-default" type="button" data-recurring-expense-detail-edit-id={item.id}>
                                <span className="btn-icon">✎</span> {tr('edit')}
                            </button>
                            <DeleteActionButton
                                action={`/api/recurring-expenses/${item.id}?returnTo=${encodeURIComponent(returnTo)}`}
                                confirmMessage={tr('removeThisRecurringExpenseThisActionCannot')}
                                className="btn btn-lg btn-danger"><span className="btn-icon">🗑</span> {tr('delete')}
                            </DeleteActionButton>
                        </div>
                </div>
            </div>

                <MobileRecordViews kind="expense" title={tr('generatedExpenses')} linkLabel={tr('viewGeneratedExpenses')} count={item.generatedExpenses.length} summary={<>
                <div className="record-detail-action-row hidden-sm-down">
                    <div className="left-side">
                        <DetailBackButton href={returnTo}/>
                    </div>
                    <div className="right-side">
                    <RecurringStateToggle kind="expense" id={item.id} active={item.isActive} archived={Boolean(item.archivedAt)} returnTo={encodedCurrentDetailReturnTo}/>
                        <RecurringDetailActionsMenu>
                        <summary className="btn btn-lg btn-default btn-ghost" aria-label={tr('recurringExpenseActions')} title={tr('recurringExpenseActions')}>
                            <span className="btn-icon"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg></span>
                        </summary>
                        <div className="recurring-detail-actions-panel">
                            <button className="btn btn-lg btn-default" type="button" data-recurring-expense-detail-edit-id={item.id}><span className="btn-icon">✎</span> {tr('edit')}</button>
                        <DeleteActionButton
                            action={`/api/recurring-expenses/${item.id}?returnTo=${encodeURIComponent(returnTo)}`}
                            confirmMessage={tr('removeThisRecurringExpenseThisActionCannot')}
                            className="btn btn-lg btn-danger"
                        >
                            <span className="btn-icon">🗑</span> {tr('delete')}
                        </DeleteActionButton>
                        </div>
                    </RecurringDetailActionsMenu>
                    <div className="recurring-detail-actions-inline">
                            <button className="btn btn-lg btn-default" type="button" data-recurring-expense-detail-edit-id={item.id}><span className="btn-icon">✎</span> {tr('edit')}</button>
                        <DeleteActionButton
                            action={`/api/recurring-expenses/${item.id}?returnTo=${encodeURIComponent(returnTo)}`}
                            confirmMessage={tr('removeThisRecurringExpenseThisActionCannot')}
                            className="btn btn-lg btn-danger"
                        >
                            <span className="btn-icon">🗑</span> {tr('delete')}
                        </DeleteActionButton>
                        </div>
                    </div>
                </div>

                <section className="record-detail-hero">
                    <div>
                        <div className="record-detail-title-block">
                            <p className="record-detail-kicker">
                                <span>{tr('recurringExpense')}{item.id}</span>
                            </p>
                            <p className="record-detail-kicker">
                                <span className={badgeClass('tone-neutral')}>{expenseTypeLabel}</span>
                                <RecurringDetailState id={item.id} active={item.isActive} archived={Boolean(item.archivedAt)} variant="badge"/>
                            </p>
                            <h1>{item.supplierId ?
                                <Link href={`/suppliers/${item.supplierId}?returnTo=${encodedCurrentDetailReturnTo}`}>{merchant}</Link> : merchant}</h1>
                            <div className="record-detail-meta-line">
                                <span>{item.category ? categoryLabel(item.category, item.category.name) : tr('uncategorised')}</span>
                                <span className="recurring-detail-description">{item.description ?? tr('recurringExpenseWithoutDescription')}</span>
                            </div>
                        </div>
                    </div>

                    <aside className="record-detail-amount-panel">
                        <div className="record-detail-amount-panel-header-row">
                            <span className="record-detail-amount-panel-header">{tr('recurringAmount')}</span>
                            {/*{item.expenseType === 'STANDARD' ? <span className={badgeClass(vatStyle.className)}>{vatStyle.label}</span> : null}*/}
                        </div>
                        <strong>{euro(item.amount.toString(), locale)}</strong>
                        <div className="record-detail-badge-row">
                            <RecurringDetailState id={item.id} active={item.isActive} archived={Boolean(item.archivedAt)} variant="summary"/>
                            <span className="badge">{cadenceLabels[item.cadence] ?? item.cadence}</span>
                        </div>
                    </aside>
                </section>

                <section className="record-detail-status-strip recurring-expense-overview">
                    <div>
                        <span>{tr('frequency')}</span>
                        <strong>{cadenceLabels[item.cadence] ?? item.cadence}</strong>
                    </div>
                    <div>
                        <span>{tr('dueDate')}</span>
                        <strong>{dueLabel(item)}</strong>
                    </div>
                    <div>
                        <span>{tr('invoicing')}</span>
                        <strong>{billingLabel(item)}</strong>
                    </div>
                    <div>
                        <span>{tr('payment')}</span>
                        <strong>{item.isAutomaticPayment ? tr('automatic') : tr('manual')}</strong>
                    </div>
                    <div>
                        <span>{tr('generation')}</span>
                        <strong>{generationTimingLabels[item.generationTiming] ?? item.generationTiming}</strong>
                    </div>
                </section>
                <RecurringDetailState id={item.id} active={item.isActive} archived={Boolean(item.archivedAt)} variant="progress"/>

                <section className="record-detail-section">
                    <div className="record-detail-section-heading">
                        <div>
                            <div className="info-title-row"><h2>{tr('recurrenceDetails')}</h2><InfoHint compactOnly title={tr('recurrenceDetails')}>{tr('ruleDetailsCategoryAndSettings')}</InfoHint></div><p className="muted info-hint-desktop-text">{tr('ruleDetailsCategoryAndSettings')}</p>
                        </div>
                    </div>
                    <div className="record-detail-status-strip recurring-expense-data">
                        <div className="recurring-expense-description-row">
                            <span>{tr('description')}</span>
                            <strong>{item.description ?? '-'}</strong>
                        </div>
                        <div>
                            <span>{item.expenseType === 'PAYROLL' ? tr('employee') : item.expenseType === 'TAX_CONTRIBUTION' ? tr('taxAuthority') : tr('supplier')}</span>
                            <strong>{item.supplierId ?
                                <Link href={`/suppliers/${item.supplierId}?returnTo=${encodedCurrentDetailReturnTo}`}>{merchant}</Link> : merchant}</strong>
                        </div>
                        <div>
                            <span>{tr('category')}</span>
                            <strong>{item.category ? categoryLabel(item.category, item.category.name) : tr('uncategorised')}</strong>
                        </div>
                        <div>
                            <span>{tr('startDate')}</span>
                            <strong>{dateLabel(item.startDate)}</strong>
                        </div>
                        <div>
                            <span>{tr('endDate')}</span>
                            <strong>{item.endDate ? dateLabel(item.endDate) : tr('noEndDate')}</strong>
                        </div>
                        <div>
                            <span>{tr('status')}</span>
                            <RecurringDetailState id={item.id} active={item.isActive} archived={Boolean(item.archivedAt)} variant="text"/>
                        </div>
                        <div>
                            <span>{tr('deduction')}</span>
                            <strong>{item.isDeclared ? '✓ ' + tr('yes') : '✕ No' }</strong>
                            {/*<strong>{booleanBadge(item.isDeclared)}</strong>*/}
                        </div>
                        <div>
                            <span>{tr('eInvoice')}</span>
                            <strong>{item.hasElectronicInvoice ? '✓ ' + tr('yes') : '✕ No' }</strong>
                            {/*<strong>{booleanBadge(item.hasElectronicInvoice)}</strong>*/}
                        </div>
                    </div>
                </section>

                <section className="record-detail-section">
                    <div className="record-detail-section-heading">
                        <div>
                            <div className="info-title-row"><h2>{tr('paymentRule')}</h2><InfoHint compactOnly title={tr('paymentRule')}>{tr('paymentMethodBankAndNotesForThis')}</InfoHint></div><p className="muted info-hint-desktop-text">{tr('paymentMethodBankAndNotesForThis')}</p>
                        </div>
                    </div>
                    <div className="record-detail-status-strip recurring-expense-data">
                        <div>
                            <span>{tr('paymentChannel')}</span>
                            <strong>{paymentChannelName ? `${item.paymentMethod?.icon ?? ' • '} ${paymentChannelName}` : '-'}</strong>
                        </div>
                        <div>
                            <span>{tr('bank')}</span>
                            <strong>{item.bank ? `${item.bank.icon ?? ' • '} ${item.bank.name}` : '-'}</strong>
                        </div>
                        <div>
                            <span>{tr('automaticPayment')}</span>
                            <strong>{Boolean(paymentChannelName || item.bankId) ? '✓ ' + tr('yes') : tr('no2')}</strong>
                        </div>
                        <div>
                            <span>{tr('dueDay')}</span>
                            <strong>{dueLabel(item)}</strong>
                        </div>
                    </div>
                </section>

                <section className="record-detail-section">
                    <div className="record-detail-item record-detail-item-wide">
                        <span>{tr('notes')}</span>
                        <strong className="displayed-notes">{item.notes ?? '-'}</strong>
                    </div>
                </section>

                </>}>
                <section className="record-detail-section record-list-card record-list-grid recurring-generated-list">
                    <div className="record-detail-section-heading mobile-record-list-header">
                        <div>
                            <div className="info-title-row"><h2>{tr('generatedExpenses')}</h2><InfoHint compactOnly title={tr('generatedExpenses')}>{tr('latestExpensesGeneratedByThisRule')}</InfoHint></div><p className="muted info-hint-desktop-text">{tr('latestExpensesGeneratedByThisRule')}</p>
                        </div>
                        <span className="badge">{item.generatedExpenses.length} {tr('records')} {euro(generatedTotal, locale)}</span>
                        <MobileRecordCloseButton/>
                    </div>

                    <div className="recurring-generated-expenses-list">
                        <ExpensesList
                            timeZone={current.company.timeZone}
                            expenses={item.generatedExpenses}
                            returnTo={encodedRecurringDetailHref}
                            showSupplierColumn={false}
                            selectable
                            formId="recurringGeneratedExpenseBulkForm"
                            categories={orderedCategories.map(category => ({
                                id: category.id,
                                code: category.code,
                                name: category.name,
                                icon: category.icon,
                                isVatSettlementDefault: category.id === current.workspace.vatSettlementCategoryId
                            }))}
                            banks={orderedBanks.map(bank => ({
                                id: bank.id,
                                name: bank.name,
                                icon: bank.icon,
                                isFallback: bank.isFallback,
                                isPrimary: bank.id === current.company.primaryBankId
                            }))}
                            paymentMethods={expensePaymentMethods.map(method => ({
                                id: method.id,
                                name: method.name,
                                icon: method.icon,
                                kind: method.kind,
                                isFallback: method.isFallback,
                                systemRole: method.systemRole
                            }))}
                            suppliers={suppliers.map(supplier => ({
                                id: supplier.id,
                                businessName: supplier.businessName,
                                alias: supplier.alias,
                                email: supplier.email,
                                vatNumber: supplier.vatNumber,
                                iban: supplier.iban,
                                pec: supplier.pec,
                                taxCodeSdi: supplier.taxCodeSdi,
                                internalNotes: supplier.internalNotes,
                                defaultExpenseCategoryId: supplier.defaultExpenseCategoryId,
                                defaultVatRate: supplier.defaultVatRate?.toString() ?? null,
                                systemRole: supplier.systemRole
                            }))}
                            mobileLabel={tr('generatedExpensesOnMobile')}
                            emptyMessage={tr('thisRecurrenceHasNotGeneratedAnyExpenses')}
                        />
                    </div>
                </section>
            </MobileRecordViews>
            </article>
        </div>
    </div></RecurringStateProvider>;
}
