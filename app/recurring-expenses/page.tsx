import InfoHint from '@/components/InfoHint';
import RecurringStateProvider from '@/components/RecurringStateProvider';
import {employeeNameSearch} from '@/lib/live-search';
import {prisma} from '@/lib/prisma';
import RecurringExpensesList from '@/components/RecurringExpensesList';
import NewRecurringExpensePanel from '@/components/NewRecurringExpensePanel';
import ActionFeedbackBanner from '@/components/ActionFeedbackBanner';
import {requireWorkspace} from '@/lib/auth';
import {orderBanks, orderExpenseCategories, orderPaymentMethods} from '@/lib/workspace-defaults';
import {stripFlashRecord} from '@/lib/flash';

function inputDefault(searchParams: Record<string, string | string[] | undefined>, key: string) {
    const value = searchParams[key];
    return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

function decimalFilter(minValue: string, maxValue: string) {
    const min = Number(String(minValue || '').replace(',', '.'));
    const max = Number(String(maxValue || '').replace(',', '.'));
    const filter: Record<string, number> = {};
    if (Number.isFinite(min) && minValue !== '') filter.gte = min;
    if (Number.isFinite(max) && maxValue !== '') filter.lte = max;
    return Object.keys(filter).length ? filter : undefined;
}

export default async function RecurringExpensesPage({searchParams}: {
    searchParams?: Promise<Record<string, string | string[] | undefined>>
}) {
    const current = await requireWorkspace('/recurring-expenses');
    const rawFilters = (await searchParams) ?? {};
    const filters = stripFlashRecord(rawFilters);
    const merchantFilter = inputDefault(filters, 'merchant').trim();
    const descriptionFilter = inputDefault(filters, 'description').trim();
    const categoryFilter = inputDefault(filters, 'categoryId');
    const activeFilter = inputDefault(filters, 'isActive');
    const cadenceFilter = inputDefault(filters, 'cadence');
    const billingModeFilter = inputDefault(filters, 'billingPeriodMode');
    const paymentMethodFilter = inputDefault(filters, 'paymentMethodId');
    const bankFilter = inputDefault(filters, 'bankId');
    const amountMinFilter = inputDefault(filters, 'amountMin');
    const amountMaxFilter = inputDefault(filters, 'amountMax');
    const amountWhere = decimalFilter(amountMinFilter, amountMaxFilter);
    const where: Record<string, any> = {workspaceId: current.workspace.id, companyId: current.company.id};

    if (merchantFilter) {
        where.OR = [
            {merchant: {contains: merchantFilter, mode: 'insensitive'}},
            {supplier: {businessName: {contains: merchantFilter, mode: 'insensitive'}}}
        ];
    }
    const search = inputDefault(filters, 'search').trim();
    if (search) where.AND = [{
        OR: [
            {merchant: {contains: search, mode: 'insensitive'}},
            {supplier: {businessName: {contains: search, mode: 'insensitive'}}},
            {description: {contains: search, mode: 'insensitive'}},
            {employee: {AND: employeeNameSearch(search)}}
        ]
    }];
    if (descriptionFilter) where.description = {contains: descriptionFilter, mode: 'insensitive'};
    if (categoryFilter) where.categoryId = Number(categoryFilter);
    if (activeFilter === 'true') where.isActive = true;
    if (activeFilter === 'false') where.isActive = false;
    if (cadenceFilter) where.cadence = cadenceFilter;
    if (billingModeFilter) where.billingPeriodMode = billingModeFilter;
    if (paymentMethodFilter) where.paymentMethodId = Number(paymentMethodFilter);
    if (bankFilter) where.bankId = Number(bankFilter);
    if (amountWhere) where.amount = amountWhere;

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
            activated: 'Ricorrenze attivate.', deactivated: 'Ricorrenze disattivate.',
            created: 'Spesa ricorrente creata.',
            updated: 'Spesa ricorrente aggiornata.',
            deleted: 'Spesa ricorrente rimossa.',
            bulk_updated: 'Uscite ricorrenti aggiornate.',
            bulk_deleted: 'Uscite ricorrenti rimosse.'
        },
        errorMessages: {
            invalid_state: 'Impossibile cambiare stato: controlla la selezione e aggiorna la data di fine delle ricorrenze scadute prima di riattivarle.',
            invalid: 'Controlla i dati della spesa ricorrente.',
            supplier_not_found: 'Fornitore non trovato. Aggiungilo prima con il pulsante Nuovo nel campo Esercente, poi salva la spesa ricorrente.',
            not_found: 'Spesa ricorrente non trovata.',
            in_use: 'La spesa ricorrente è collegata ad altri movimenti.'
        }
    };

    return <RecurringStateProvider>
        <div className="grid recurring-expenses-page-content">
            <div className="toolbar-card record-toolbar-card">
                <div>
                    <div className="info-title-row"><h2>Uscite ricorrenti</h2>
                        <InfoHint compactOnly title="Uscite ricorrenti">Gestisci le regole di spesa ricorrente.</InfoHint>
                    </div>
                    <p className="muted info-hint-desktop-text">Gestisci le regole di spesa ricorrente.</p>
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
                defaultSavedMessage="Operazione completata."
                defaultErrorMessage="Impossibile completare l’operazione."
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
