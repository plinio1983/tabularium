import {getTranslations} from 'next-intl/server';
import InfoHint from '@/components/InfoHint';
import RecurringStateProvider from '@/components/RecurringStateProvider';
import {recurringExpenseWhere} from '@/lib/recurring-search';
import {prisma} from '@/lib/prisma';
import RecurringExpensesList from '@/components/RecurringExpensesList';
import NewRecurringExpensePanel from '@/components/NewRecurringExpensePanel';
import ActionFeedbackBanner from '@/components/ActionFeedbackBanner';
import {requireWorkspace} from '@/lib/auth';
import {orderBanks, orderExpenseCategories, orderPaymentMethods} from '@/lib/workspace-defaults';
import {stripFlashRecord} from '@/lib/flash';

export default async function RecurringExpensesPage({searchParams}: {
    searchParams?: Promise<Record<string, string | string[] | undefined>>
}) {
    const tr = await getTranslations('records');
    const current = await requireWorkspace('/recurring-expenses');
    const rawFilters = (await searchParams) ?? {};
    const filters = stripFlashRecord(rawFilters);
    const where = recurringExpenseWhere(filters, current.workspace.id, current.company.id);
    const [items, categories, banks, paymentMethods, suppliers, employees] = await Promise.all([
        prisma.recurringExpense.findMany({
            where,
            include: {
                supplier: true,
                taxAuthority: true,
                employee: true,
                category: true,
                bank: true,
                paymentMethod: true
            },
            orderBy: [{isActive: 'desc'}, {startDate: 'asc'}]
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

    const orderedBanks = orderBanks(banks);
    const expensePaymentMethods = orderPaymentMethods(paymentMethods, 'EXPENSE');
    const orderedCategories = orderExpenseCategories(categories);
    const flashMessages = {
        savedMessages: {
            activated: tr('recurrencesEnabled'), deactivated: tr('recurrencesDisabled'),
            created: tr('recurringExpenseCreated'),
            updated: tr('recurringExpenseUpdated'),
            deleted: tr('recurringExpenseRemoved'),
            bulk_updated: tr('recurringExpensesUpdated'),
            bulk_deleted: tr('recurringExpensesRemoved')
        },
        errorMessages: {
            invalid_state: tr('unableToChangeStatusCheckYourSelection'),
            invalid: tr('checkTheRecurringExpenseDetails'),
            supplier_not_found: tr('supplierNotFoundUseNewInThe2'),
            not_found: tr('recurringExpenseNotFound'),
            in_use: tr('thisRecurringExpenseIsLinkedToOther')
        }
    };

    return <RecurringStateProvider>
        <div className="grid recurring-expenses-page-content">
            <div className="toolbar-card record-toolbar-card">
                <div>
                    <div className="info-title-row"><h2>{tr('recurringExpenses')}</h2>
                        <InfoHint compactOnly title={tr('recurringExpenses')}>{tr('manageRecurringExpenseRules')}</InfoHint>
                    </div>
                    <p className="muted info-hint-desktop-text">{tr('manageRecurringExpenseRules')}</p>
                </div>
                <NewRecurringExpensePanel
                    categories={orderedCategories.map(c => ({id: c.id, code: c.code, name: c.name, icon: c.icon}))}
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
                        isFallback: method.isFallback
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
                        defaultVatRate: s.defaultVatRate?.toString() ?? null
                    }))}
                    employees={employees.map(e => ({
                        id: e.id,
                        firstName: e.firstName,
                        lastName: e.lastName,
                        employeeCode: e.employeeCode,
                        status: e.status
                    }))}
                />
            </div>
            <ActionFeedbackBanner
                searchParams={rawFilters}
                savedMessages={flashMessages.savedMessages}
                errorMessages={flashMessages.errorMessages}
                defaultSavedMessage={tr('operationCompleted')}
                defaultErrorMessage={tr('unableToCompleteTheOperation')}
            />
            <RecurringExpensesList
                items={items}
                filters={filters}
                categories={orderedCategories.map(c => ({id: c.id, code: c.code, name: c.name, icon: c.icon}))}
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
                    isFallback: method.isFallback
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
                    defaultVatRate: s.defaultVatRate?.toString() ?? null
                }))}
                employees={employees.map(e => ({
                    id: e.id,
                    firstName: e.firstName,
                    lastName: e.lastName,
                    employeeCode: e.employeeCode,
                    status: e.status
                }))}
            />
        </div>
    </RecurringStateProvider>;
}
