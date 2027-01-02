import AccountingYearPicker from '@/components/AccountingYear';
import {useTranslations} from 'next-intl';
import {getTranslations, getLocale} from 'next-intl/server';
import MovementLedgerLink from '@/components/MovementLedgerLink';
import {linkedRecordListHref, summaryListHref} from '@/lib/linked-record-list';
import InfoHint from '@/components/InfoHint';
import MobileRecordViews, {MobileRecordCloseButton} from '@/components/MobileRecordViews';
import ExpenseNewTriggerButton from '@/components/ExpenseNewTriggerButton';
import DetailActionsBar from '@/components/DetailActionsBar';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {prisma} from '@/lib/prisma';
import {euro, moneyTone} from '@/lib/money';
import {requireWorkspace} from '@/lib/auth';
import {detailBackHref} from '@/lib/detail-navigation';
import ExpensesList from '@/components/ExpensesList';
import NewExpensePanel from '@/components/NewExpensePanel';
import DetailBackButton from '@/components/DetailBackButton';
import SupplierEditModalController from '@/components/SupplierEditModalController';
import DeleteActionButton from '@/components/DeleteActionButton';
import {badgeClass, paymentStatusStyles, yesNoStyles} from '@/lib/expense-ui';
import {orderBanks, orderExpenseCategories, orderPaymentMethods} from '@/lib/workspace-defaults';
import {accountingYear} from '@/lib/accounting-year';
import CopyValueButton from '@/components/CopyValueButton';
import {isExpenseInvoiceNotReceived} from '@/lib/expense-invoice';

function valueOrDash(value?: string | null) {
    return value && value.trim() ? value : '-';
}

function CopyableField({label, value, className}: {
    label: string;
    value?: string | null;
    className?: string | undefined
}) {
    const tr = useTranslations('records');
    const displayValue = valueOrDash(value);
    return <div className={`${className} copyable-detail-field`}>
        <span>{label}</span>
        <strong className={label === tr('internalNotes') ? 'displayed-notes' : undefined}>{displayValue}</strong>
        <CopyValueButton value={displayValue === '-' ? '' : displayValue}/>
    </div>;
}

export default async function SupplierDetailPage({params, searchParams}: {
    params: Promise<{ id: string }>;
    searchParams?: Promise<Record<string, string | string[] | undefined>>
}) {
    const tr = await getTranslations('records');
    const locale = await getLocale();
    const current = await requireWorkspace('/suppliers');
    const {id} = await params;
    const query = (await searchParams) ?? {};
    const rawReturnTo = Array.isArray(query.returnTo) ? query.returnTo[0] : query.returnTo;
    const returnTo = detailBackHref(rawReturnTo, `/suppliers/${id}`, '/suppliers');
    const [supplier, categories, banks, paymentMethods, suppliers] = await Promise.all([
        prisma.supplier.findUnique({
            where: {id: Number(id)},
            include: {
                defaultExpenseCategory: true,
                expenses: {
                    where: {companyId: current.company.id},
                    include: {
                        payments: {include: {paymentMethod: true}, orderBy: {id: 'asc'}},
                        category: true,
                        supplier: true
                    },
                    orderBy: [{year: 'desc'}, {month: 'desc'}, {receivedDate: 'desc'}]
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
        })
    ]);
    if (!supplier || supplier.workspaceId !== current.workspace.id) notFound();
    const orderedCategories = orderExpenseCategories(categories);
    const orderedBanks = orderBanks(banks);
    const expensePaymentMethods = orderPaymentMethods(paymentMethods, 'EXPENSE');

    const openExpenses = supplier.expenses.map(expense => {
        const amount = Number(expense.amount.toString());
        const paid = expense.payments.reduce((sum, payment) => sum + Number(payment.amount.toString()), 0);
        return {expense, residual: Math.max(0, amount - paid)};
    }).filter(item => item.residual > 0);
    const amountToPay = openExpenses.reduce((sum, item) => sum + item.residual, 0);
    const supplierDetailHref = `/suppliers/${supplier.id}`;
    const encodedSupplierDetailHref = encodeURIComponent(`${supplierDetailHref}?${new URLSearchParams({
        mobileList: '1',
        returnTo
    })}`);
    const selectedYear = accountingYear(current);
    const annualExpenses = supplier.expenses.filter(expense => expense.year === selectedYear);
    const annualPurchasedAmount = annualExpenses.reduce((sum, expense) => sum + Number(expense.amount.toString()), 0);
    const invoiced = await prisma.expense.aggregate({
        where: {
            workspaceId: current.workspace.id,
            companyId: current.company.id,
            supplierId: supplier.id,
            isDeclared: true,
            invoiceStatus: {in: ['RICEVUTA', 'INVIATA_SDI']},
            expenseType: {notIn: ['VAT_SETTLEMENT', 'TAX_CONTRIBUTION', 'PAYROLL']},
        },
        _sum: {amount: true},
        _count: {_all: true},
    });
    const invoicedAmount = Number(invoiced._sum.amount ?? 0);
    const invoicedOrderCount = invoiced._count._all;
    const uninvoicedExpenses = supplier.expenses.filter(isExpenseInvoiceNotReceived);
    const uninvoicedAmount = uninvoicedExpenses.reduce((sum, expense) => sum + Number(expense.amount.toString()), 0);

    const origin = `/suppliers/${supplier.id}?${new URLSearchParams({returnTo})}`;
    const listHref = linkedRecordListHref('supplier', supplier.id, origin);
    const ledgerLink = <MovementLedgerLink kind="supplier" id={supplier.id} origin={origin}/>;
    const openHref = summaryListHref(listHref, {residual: 'open'});
    const annualHref = summaryListHref(listHref, {accountingYear: selectedYear});
    const invoicedHref = summaryListHref(listHref, {invoiceStatus: 'received'});
    const uninvoicedHref = summaryListHref(listHref, {invoiceStatus: 'not_received'});

    return <div className="grid record-detail-page party-detail-page supplier-detail-page">
        <SupplierEditModalController categories={orderedCategories.map(category => ({
            id: category.id,
            name: category.name,
            icon: category.icon
        }))}/>
        <NewExpensePanel
            categories={orderedCategories.map(c => ({
                id: c.id,
                code: c.code,
                name: c.name,
                icon: c.icon,
                isVatSettlementDefault: c.id === current.workspace.vatSettlementCategoryId
            }))}
            banks={orderedBanks.map(b => ({
                id: b.id,
                name: b.name,
                icon: b.icon,
                isFallback: b.isFallback,
                isPrimary: b.id === current.company.primaryBankId
            }))}
            paymentMethods={expensePaymentMethods.map(method => ({
                id: method.id,
                name: method.name,
                icon: method.icon,
                kind: method.kind,
                isFallback: method.isFallback,
                systemRole: method.systemRole,
                isExpenseDefault: method.isExpenseDefault,
                cashRegisterDefaultBankId: method.cashRegisterDefaultBankId
            }))}
            suppliers={suppliers.map(s => ({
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
            }))}
            skipTypeStep
            initialExpense={{expenseType: 'STANDARD', supplierId: supplier.id, merchant: supplier.businessName}}
            initialOpen={(Array.isArray(query.new) ? query.new[0] : query.new) === '1'}
            showToolbar={false}
        />
        <MobileRecordViews linkedListHref={listHref} kind="expense" title={tr('linkedExpenses')} linkLabel={tr('linkedExpenses')}
                           count={supplier.expenses.length} mobileListAction={ledgerLink} summary={<>
            <div className="record-detail-shell">
                <article className="record-detail-document party-detail-document">
                <div className="record-detail-action-row record-detail-responsive-actions hidden-sm-up">
                    <div className="left-side">
                        <DetailBackButton href={returnTo}/>
                    </div>
                    {!supplier.systemRole ? <div className="right-side">
                        <DetailActionsBar beforeMenu={<AccountingYearPicker/>} mobileMenuOnly
                            primary={<>
                                <button className="btn btn-lg btn-option" type="button"
                                        data-supplier-edit-id={supplier.id}><span className="btn-icon">✎</span> {tr('edit')}
                                </button>
                                <ExpenseNewTriggerButton className="btn btn-lg btn-option"><span
                                    className="btn-icon btn-icon-add">＋</span> {tr('expense4')}</ExpenseNewTriggerButton>
                                <DeleteActionButton action={'/api/suppliers/' + supplier.id}
                                                    confirmMessage={tr('removeThisSupplierThisActionCannotBe')}
                                                    className="btn btn-lg btn-option detail-actions-delete"><span
                                    className="btn-icon">🗑</span> {tr('delete')}</DeleteActionButton>
                            </>}
                        />
                    </div> : <div className="right-side"><AccountingYearPicker/><span className="badge">{tr('systemSupplier')}</span></div>}
                </div>
                    <div className="record-detail-action-row record-detail-responsive-actions hidden-sm-down">
                        <div className="left-side">
                            <DetailBackButton href={returnTo}/>
                        </div>
                        {!supplier.systemRole ? <div className="right-side">
                            <DetailActionsBar mobileMenuOnly
                                primary={<>
                                    <button className="btn btn-lg btn-option" type="button"
                                            data-supplier-edit-id={supplier.id}><span
                                        className="btn-icon">✎</span> {tr('edit')}
                                    </button>
                                    <ExpenseNewTriggerButton className="btn btn-lg btn-option"><span
                                        className="btn-icon btn-icon-add">＋</span> {tr('expense4')}</ExpenseNewTriggerButton>
                                    <DeleteActionButton action={'/api/suppliers/' + supplier.id}
                                                        confirmMessage={tr('removeThisSupplierThisActionCannotBe')}
                                                        className="btn btn-lg btn-option detail-actions-delete"><span
                                        className="btn-icon">🗑</span> {tr('delete')}</DeleteActionButton>
                                </>}
                            />
                        </div> : <span className="badge">{tr('systemSupplier')}</span>}
                    </div>
                    <section className="record-detail-hero">
                        <div>
                            <div className="record-detail-title-block">
                                <p className="record-detail-kicker">{tr('supplier3')}{supplier.id}</p>
                                <h1>{supplier.businessName}</h1>
                                <div className="record-detail-meta-line">
                                    {supplier.alias?.trim() ? <span className="supplier-detail-alias">{supplier.alias}</span> : null}
                                    <span className="badge supplier-default-category-badge">
                {supplier.defaultExpenseCategory
                    ? `${supplier.defaultExpenseCategory.icon ? `${supplier.defaultExpenseCategory.icon} ` : ''}${supplier.defaultExpenseCategory.name}`
                    : tr('categoryNotSet')}
                </span>
                                </div>
                            </div>
                        </div>

                        <aside className="record-detail-amount-panel">
                            <div className="record-detail-amount-panel-header-row">
                                <span className="record-detail-amount-panel-header">{tr('outstanding3')}</span>
                            </div>
                            <strong
                                className={amountToPay > 0 ? 'text-warning' : 'text-ok'}>
                                <Link className="party-summary-link" href={openHref} prefetch={false} aria-label={tr('outstandingExpenses', {v0: euro(amountToPay, locale)})}>{euro(amountToPay, locale)}</Link>
                            </strong>
                            <div className="record-detail-badge-row">
                                {/*<span className={badgeClass(amountToPay > 0 ? paymentStatusStyles.DA_PAGARE.className : yesNoStyles.yes.className)}>*/}
                                {/*  {amountToPay > 0 ? `${paymentStatusStyles.DA_PAGARE.icon} Da saldare` : `${yesNoStyles.yes.icon} In pari`}*/}
                                {/*</span>*/}
                                {/*<span className="badge">{supplier.expenses.length} spese collegate</span>*/}
                                <span
                                    className={badgeClass(amountToPay > 0 ? paymentStatusStyles.DA_PAGARE.className : yesNoStyles.yes.className)}>
                {openExpenses.length} {tr('openOrders', {count: openExpenses.length})}
              </span>
                                <span className="badge">{supplier.expenses.length} {tr('linkedExpenses2', {count: supplier.expenses.length})}</span>
                            </div>
                        </aside>
                    </section>

                    <section className="record-detail-status-strip supplier-purchase-summary"
                             aria-label={tr('supplierPurchaseSummary')}>
                        <Link className="party-summary-link" href={listHref} prefetch={false}>
                            <span>{tr('linkedExpenses')}</span>
                            <strong>{supplier.expenses.length}</strong>
                        </Link>
                        <Link className="party-summary-link" href={annualHref} prefetch={false}>
                            <span>{tr('purchased')} {selectedYear}</span>
                            <strong>{euro(annualPurchasedAmount, locale)}</strong>
                        </Link>
                        <Link className="party-summary-link" href={invoicedHref} prefetch={false}>
                            <span>{tr('totalInvoiced')}</span>
                            <strong>{euro(invoicedAmount, locale)}</strong>
                            <small className="muted">{invoicedOrderCount} {invoicedOrderCount === 1 ? tr('invoicedOrder') : tr('invoicedOrders')}</small>
                        </Link>
                        <Link className="party-summary-link" href={uninvoicedHref} prefetch={false}>
                            <span>{tr('notYetInvoiced')}</span>
                            <strong className={uninvoicedAmount > 0 ? 'text-warning' : undefined}>{euro(uninvoicedAmount, locale)}</strong>
                            {uninvoicedExpenses.length > 0 && <small className="muted">{uninvoicedExpenses.length} {uninvoicedExpenses.length === 1 ? tr('orderWithoutAnInvoice') : tr('ordersWithoutInvoices')}</small>}
                        </Link>
                    </section>

                    {!supplier.systemRole ? <div className="supplier-detail-mobile-add-order">
                        <ExpenseNewTriggerButton className="btn btn-lg btn-primary">
                            <span className="btn-icon btn-icon-add" aria-hidden="true">＋</span>{tr('addOrder')}
                        </ExpenseNewTriggerButton>
                    </div> : null}
                    <details className="record-detail-section party-detail-collapsible">
                        <summary className="record-detail-section-heading">
                            <div>
                                <div className="info-title-row"><h2>{tr('details2')}</h2><InfoHint compactOnly
                                                                                             title={tr('details2')}>{tr('supplierDetails')}</InfoHint></div>
                                <p className="muted info-hint-desktop-text">{tr('supplierDetails')}</p>
                            </div>
                            <span className="party-detail-collapsible-toggle" aria-hidden="true">⌄</span>
                        </summary>
                        <div className="record-detail-status-strip party-detail-info-strip">
                            <CopyableField label={tr('businessName')} value={supplier.businessName}/>
                            <CopyableField label={tr('contact2')} value={supplier.alias}/>
                            <CopyableField label={tr('email')} value={supplier.email}/>
                            <CopyableField label={tr('vatNoTaxCode')} value={supplier.vatNumber}/>
                            <CopyableField label={tr('sdiCode')} value={supplier.taxCodeSdi}/>
                            <CopyableField label="PEC" value={supplier.pec}/>
                            <CopyableField label="IBAN" value={supplier.iban}/>
                            <CopyableField label={tr('swift')} value={supplier.swift}/>
                            <CopyableField
                                label={tr('defaultCategory')}
                                value={supplier.defaultExpenseCategory
                                    ? `${supplier.defaultExpenseCategory.icon ? `${supplier.defaultExpenseCategory.icon} ` : ''}${supplier.defaultExpenseCategory.name}`
                                    : null}
                            />
                            <CopyableField
                                label={tr('defaultVatRate')}
                                value={supplier.defaultVatRate == null ? null : `${supplier.defaultVatRate.toString()}%`}
                            />
                            <CopyableField label={tr('internalNotes')} value={supplier.internalNotes} className="span-2"/>
                        </div>
                    </details>
                </article>
            </div>

        </>}>
            <div className="card record-list-card record-list-grid supplier-linked-expenses-list">
                <div className="list-heading mobile-record-list-header">
                    <div>
                        <h2>{tr('linkedExpenses')}</h2>
                        <p className="muted">{tr('resultsShown')} {supplier.expenses.length}</p>
                    </div>
                    {ledgerLink}
                    <MobileRecordCloseButton/>
                </div>

                <ExpensesList
                    timeZone={current.company.timeZone}
                    expenses={supplier.expenses}
                    returnTo={encodedSupplierDetailHref}
                    showSupplierColumn={false}
                    selectable
                    formId="expenseBulkForm"
                    categories={orderedCategories.map(c => ({
                        id: c.id,
                        code: c.code,
                        name: c.name,
                        icon: c.icon,
                        isVatSettlementDefault: c.id === current.workspace.vatSettlementCategoryId
                    }))}
                    banks={orderedBanks.map(b => ({
                        id: b.id,
                        name: b.name,
                        icon: b.icon,
                        isFallback: b.isFallback,
                        isPrimary: b.id === current.company.primaryBankId
                    }))}
                    paymentMethods={expensePaymentMethods.map(method => ({
                        id: method.id,
                        name: method.name,
                        icon: method.icon,
                        kind: method.kind,
                        isFallback: method.isFallback,
                        systemRole: method.systemRole,
                        isExpenseDefault: method.isExpenseDefault,
                        cashRegisterDefaultBankId: method.cashRegisterDefaultBankId
                    }))}
                    suppliers={suppliers.map(s => ({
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
                    }))}
                    mobileLabel={tr('linkedExpensesOnMobile')}
                    emptyMessage={tr('noExpensesLinkedToThisSupplier')}
                />
            </div>
        </MobileRecordViews>
    </div>;
}
