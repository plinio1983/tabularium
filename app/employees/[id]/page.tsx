import AccountingYearPicker from '@/components/AccountingYear';
import {accountingYear} from '@/lib/accounting-year';
import {getTranslations, getLocale} from 'next-intl/server';
import MovementLedgerLink from '@/components/MovementLedgerLink';
import Link from 'next/link';
import {linkedRecordListHref, summaryListHref} from '@/lib/linked-record-list';
import EmployeeStateSwitch from '@/components/EmployeeStateSwitch';
import ResponsiveDetailSection from '@/components/ResponsiveDetailSection';
import InfoHint from '@/components/InfoHint';
import MobileRecordViews, {MobileRecordCloseButton} from '@/components/MobileRecordViews';
import ExpenseNewTriggerButton from '@/components/ExpenseNewTriggerButton';
import DetailActionsBar from '@/components/DetailActionsBar';
import {notFound} from 'next/navigation';
import {prisma} from '@/lib/prisma';
import {requireWorkspaceRole, workspaceOperationalRoles} from '@/lib/auth';
import {employeeCompensationTotals} from '@/lib/employees';
import {euro} from '@/lib/money';
import {detailBackHref} from '@/lib/detail-navigation';
import DetailBackButton from '@/components/DetailBackButton';
import EmployeeEditModalController from '@/components/EmployeeEditModalController';
import DeleteActionButton from '@/components/DeleteActionButton';
import CopyValueButton from '@/components/CopyValueButton';
import ExpensesList from '@/components/ExpensesList';
import NewExpensePanel from '@/components/NewExpensePanel';
import {orderBanks, orderExpenseCategories, orderPaymentMethods} from '@/lib/workspace-defaults';

const show = (value?: string | null) => value?.trim() || '—';

function Field({label, value, copy = true}: { label: string; value: string; copy?: boolean }) {
    return <div className="copyable-detail-field"><span>{label}</span><strong>{value}</strong>{copy ?
        <CopyValueButton value={value === '—' ? '' : value}/> : null}</div>;
}

export default async function EmployeeDetailPage({params, searchParams}: {
    params: Promise<{ id: string }>;
    searchParams?: Promise<Record<string, string | string[] | undefined>>
}) {
    const tr = await getTranslations('records');
    const locale = await getLocale();
    const date = (value: Date | null) => value ? new Intl.DateTimeFormat(locale, {
        dateStyle: 'long',
        timeZone: 'UTC'
    }).format(value) : '—';
    const current = await requireWorkspaceRole(workspaceOperationalRoles, '/employees');
    const {id} = await params;
    const query = (await searchParams) ?? {};
    const rawReturnTo = Array.isArray(query.returnTo) ? query.returnTo[0] : query.returnTo;
    const [employee, categories, banks, paymentMethods, suppliers, employees] = await Promise.all([
        prisma.employee.findFirst({
            where: {id: Number(id), workspaceId: current.workspace.id, companyId: current.company.id},
            include: {
                expenses: {
                    include: {
                        category: true,
                        supplier: true,
                        payments: {include: {paymentMethod: true}, orderBy: {id: 'asc'}}
                    }, orderBy: [{year: 'desc'}, {month: 'desc'}, {receivedDate: 'desc'}]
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
    if (!employee) notFound();
    const year = accountingYear(current);
    const annualExpenses = employee.expenses.filter(expense => expense.year === year);
    const annualPay = annualExpenses.reduce((total, expense) => total + Number(expense.amount), 0);
    const {paid} = employeeCompensationTotals(annualExpenses);
    const {toPay} = employeeCompensationTotals(employee.expenses);
    const back = detailBackHref(rawReturnTo, `/employees/${id}`, '/employees');
    const orderedCategories = orderExpenseCategories(categories);
    const orderedBanks = orderBanks(banks);
    const expensePaymentMethods = orderPaymentMethods(paymentMethods, 'EXPENSE');
    const employeeDetailHref = `/employees/${employee.id}`;
    const encodedEmployeeDetailHref = encodeURIComponent(`${employeeDetailHref}?${new URLSearchParams({
        mobileList: '1',
        returnTo: back
    })}`);
    const categoryOptions = orderedCategories.map(category => ({
        id: category.id,
        code: category.code,
        name: category.name,
        icon: category.icon,
        isVatSettlementDefault: category.id === current.workspace.vatSettlementCategoryId
    }));
    const bankOptions = orderedBanks.map(bank => ({
        id: bank.id,
        name: bank.name,
        icon: bank.icon,
        isFallback: bank.isFallback,
        isPrimary: bank.id === current.company.primaryBankId
    }));
    const paymentMethodOptions = expensePaymentMethods.map(method => ({
        id: method.id,
        name: method.name,
        icon: method.icon,
        kind: method.kind,
        isFallback: method.isFallback,
        systemRole: method.systemRole,
        isExpenseDefault: method.isExpenseDefault,
        cashRegisterDefaultBankId: method.cashRegisterDefaultBankId
    }));
    const supplierOptions = suppliers.map(supplier => ({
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
    }));
    const employeeOptions = employees.map(item => ({
        id: item.id,
        firstName: item.firstName,
        lastName: item.lastName,
        employeeCode: item.employeeCode,
        status: item.status
    }));
    const origin = `${employeeDetailHref}?${new URLSearchParams({returnTo: back})}`;
    const listHref = linkedRecordListHref('employee', employee.id, origin);
    const ledgerLink = <MovementLedgerLink kind="employee" id={employee.id} origin={origin}/>;
    const openHref = summaryListHref(listHref, {residual: 'open'});
    const annualHref = summaryListHref(listHref, {accountingYear: year});
    const paidHref = summaryListHref(annualHref, {paymentStatus: 'with_payments'});

    return <div className="grid record-detail-page party-detail-page employee-detail-page">
        <EmployeeEditModalController/><NewExpensePanel categories={categoryOptions} banks={bankOptions}
                                                       paymentMethods={paymentMethodOptions} suppliers={supplierOptions}
                                                       employees={employeeOptions} skipTypeStep initialExpense={{
        expenseType: 'PAYROLL',
        employeeId: employee.id
    }} initialOpen={(Array.isArray(query.new) ? query.new[0] : query.new) === '1'} showToolbar={false}/>
        <MobileRecordViews linkedListHref={listHref} kind="expense" title={tr('linkedExpenses')} linkLabel={tr('linkedExpenses')}
                           count={employee.expenses.length} mobileListAction={ledgerLink} summary={<>
            <div className="record-detail-shell">
                <article className="record-detail-document party-detail-document">
                <div className="record-detail-action-row record-detail-responsive-actions hidden-sm-up">
                    <div className="left-side"><DetailBackButton href={back}/></div>
                    <div className="right-side">
                        <DetailActionsBar beforeMenu={<AccountingYearPicker/>} mobileMenuOnly controlsOutsideMobileMenu
                            controls={<EmployeeStateSwitch id={employee.id} active={employee.status === 'ACTIVE'}/>}
                            primary={<>
                                <button className="btn btn-lg btn-option" type="button"
                                        data-employee-edit-id={employee.id}><span className="btn-icon">✎</span> {tr('edit')}
                                </button>
                                <ExpenseNewTriggerButton className="btn btn-lg btn-option"><span
                                    className="btn-icon btn-icon-add">＋</span> {tr('expense4')}</ExpenseNewTriggerButton>
                                <DeleteActionButton action={'/api/employees/' + employee.id}
                                                    confirmMessage={tr('permanentlyDeleteThisEmployee')}
                                                    className="btn btn-lg btn-option detail-actions-delete"><span
                                    className="btn-icon">🗑</span> {tr('delete')}</DeleteActionButton>
                            </>}
                        />
                    </div>
                </div>
                    <div className="record-detail-action-row record-detail-responsive-actions hidden-sm-down">
                        <div className="left-side"><DetailBackButton href={back}/></div>
                        <div className="right-side">
                            <DetailActionsBar mobileMenuOnly controlsOutsideMobileMenu
                                controls={<EmployeeStateSwitch id={employee.id} active={employee.status === 'ACTIVE'}/>}
                                primary={<>
                                    <button className="btn btn-lg btn-option" type="button"
                                            data-employee-edit-id={employee.id}><span
                                        className="btn-icon">✎</span> {tr('edit')}
                                    </button>
                                    <ExpenseNewTriggerButton className="btn btn-lg btn-option"><span
                                        className="btn-icon btn-icon-add">＋</span> {tr('expense4')}</ExpenseNewTriggerButton>
                                    <DeleteActionButton action={'/api/employees/' + employee.id}
                                                        confirmMessage={tr('permanentlyDeleteThisEmployee')}
                                                        className="btn btn-lg btn-option detail-actions-delete"><span
                                        className="btn-icon">🗑</span> {tr('delete')}</DeleteActionButton>
                                </>}
                            />
                        </div>
                    </div>
                    <section className="record-detail-hero">
                        <div>
                            <div className="record-detail-title-block">
                                <p className="record-detail-kicker">{tr('employee2')}{employee.id}</p>
                                <h1>{employee.firstName} {employee.lastName}</h1>
                                <div className="record-detail-meta-line">
                                    <span>{employee.employeeCode ? tr('employeeId', {v0: employee.employeeCode}) : tr('noEmployeeId')}</span><span
                                    className={`badge employee-status-badge ${employee.status === 'ACTIVE' ? 'tone-ok' : 'tone-neutral'}`}>{employee.status === 'ACTIVE' ? tr('active3') : tr('inactive')}</span>
                                </div>
                            </div>
                        </div>
                        <aside className="record-detail-amount-panel">
                            <span
                                className="record-detail-amount-panel-header">{tr('employment')}</span><strong className={`employee-relationship-state ${employee.status === 'ACTIVE' ? 'is-active' : 'is-suspended'}`}>{employee.status === 'ACTIVE' ? tr('ongoing') : tr('suspended')}</strong>
                            <div className="record-detail-badge-row">
                                <span className="badge">{tr('from')} {date(employee.hiredAt)}</span></div>
                        </aside>
                    </section>
                    <section className="record-detail-status-strip employee-compensation-summary"
                             aria-label={tr('paySummary')}>
                        <Link className="party-summary-link" href={annualHref} prefetch={false}>
                            <span>{tr('annualPay')} {year}</span>
                            <strong>{euro(annualPay, locale)}</strong>
                        </Link>
                        <Link className="party-summary-link" href={paidHref} prefetch={false}>
                            <span>{tr('payDisbursed')} {year}</span>
                            <strong className="text-ok">{euro(paid, locale)}</strong>
                        </Link>
                        <Link className="party-summary-link" href={openHref} prefetch={false}>
                            <span>{tr('outstandingPay')}</span>
                            <strong className={toPay > 0 ? 'text-warning' : 'text-ok'}>{euro(toPay, locale)}</strong>
                        </Link>
                    </section>
                    <section className="record-detail-status-strip employee-relationship-summary">
                        <div><span>{tr('status')}</span><strong>{employee.status === 'ACTIVE' ? tr('active3') : tr('inactive')}</strong>
                        </div>
                        <div><span>{tr('hireDate')}</span><strong>{date(employee.hiredAt)}</strong></div>
                        <div><span>{tr('endDate2')}</span><strong>{date(employee.terminatedAt)}</strong></div>
                    </section>
                    <div className="employee-detail-mobile-add-payroll">
                        <ExpenseNewTriggerButton className="btn btn-lg btn-primary">
                            <span className="btn-icon btn-icon-add" aria-hidden="true">＋</span>{tr('addSalaryPayment')}
                        </ExpenseNewTriggerButton>
                    </div>
                    <ResponsiveDetailSection className="record-detail-section party-detail-collapsible">
                        <summary className="record-detail-section-heading">
                            <div>
                                <div className="info-title-row"><h2>{tr('details2')}</h2><InfoHint compactOnly
                                                                                             title={tr('details2')}>{tr('employeeDetailsAndBankInformation')}</InfoHint></div>
                                <p className="muted info-hint-desktop-text">{tr('employeeDetailsAndBankInformation')}</p></div>
                            <span className="party-detail-collapsible-toggle" aria-hidden="true">⌄</span></summary>
                        <div className="record-detail-status-strip party-detail-info-strip">
                            <Field label={tr('firstName')} value={employee.firstName}/><Field label={tr('surname')}
                                                                                   value={employee.lastName}/><Field
                            label={tr('employeeId2')} value={show(employee.employeeCode)}/><Field label={tr('taxId')}
                                                                                          value={show(employee.taxCode)}/><Field
                            label={tr('email')} value={show(employee.email)}/><Field label={tr('phone')}
                                                                               value={show(employee.phone)}/><Field
                            label="IBAN" value={show(employee.iban)}/><Field label={tr('internalNotes')}
                                                                             value={show(employee.internalNotes)}/>
                        </div>
                    </ResponsiveDetailSection>
                </article>
            </div>
        </>}>
            <div className="card record-list-card record-list-grid">
                <div className="list-heading mobile-record-list-header">
                    <div><h2>{tr('linkedExpenses')}</h2><p className="muted">{tr('resultsShown')} {employee.expenses.length}</p>
                    </div>
                    {ledgerLink}
                    <MobileRecordCloseButton/>
                </div>
                <ExpensesList timeZone={current.company.timeZone} expenses={employee.expenses}
                              returnTo={encodedEmployeeDetailHref} showSupplierColumn={false} selectable
                              formId="employeeExpenseBulkForm" categories={categoryOptions} banks={bankOptions}
                              paymentMethods={paymentMethodOptions} suppliers={supplierOptions}
                              employees={employeeOptions} mobileLabel={tr('employeeExpenses')}
                              emptyMessage={tr('noExpensesLinkedToThisEmployee')}/>
            </div>
        </MobileRecordViews>
    </div>;
}
