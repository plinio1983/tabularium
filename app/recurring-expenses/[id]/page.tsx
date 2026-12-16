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

const cadenceLabels: Record<string, string> = {
    WEEKLY: 'Settimanale', MONTHLY: 'Ogni mese',
    EVERY_2_MONTHS: 'Ogni 2 mesi',
    EVERY_3_MONTHS: 'Ogni 3 mesi',
    EVERY_6_MONTHS: 'Ogni 6 mesi',
    YEARLY: 'Annuale',
    EVERY_2_YEARS: 'Ogni 2 anni'
};

const billingLabels: Record<string, string> = {
    SAME_MONTH: 'Stesso mese',
    NEXT_MONTH: 'Mese successivo',
    CUSTOM_MONTH: 'Mese impostato'
};

const generationTimingLabels: Record<string, string> = {
    FIRST_OF_MONTH: 'Il primo del mese',
    DAYS_7_BEFORE: '7 giorni prima della scadenza',
    DAYS_10_BEFORE: '10 giorni prima della scadenza',
    DAYS_15_BEFORE: '15 giorni prima della scadenza',
    DAYS_30_BEFORE: '30 giorni prima della scadenza',
    ON_DUE_DATE: 'Il giorno di scadenza'
};
const expenseTypeLabels: Record<string, string> = {
    STANDARD: 'Singola',
    TAX_CONTRIBUTION: 'Imposte',
    PAYROLL: 'Stipendio'
};

const months = ['', 'Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];

function dateLabel(value?: Date | null) {
    if (!value) return '-';
    const formatted = new Intl.DateTimeFormat('it-IT', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
    }).format(value);
    return formatted.replace(/\b([a-zàèéìòù])/, match => match.toUpperCase());
}

function booleanBadge(value: boolean) {
    const item = value ? yesNoStyles.yes : yesNoStyles.no;
    return <span className={badgeClass(item.className)}>{item.icon} {item.label}</span>;
}

function dueLabel(item: { cadence?: string; dueDay?: number | null; dueMonth?: number | null }) {
    if (item.cadence === 'WEEKLY') return weekdayLabel(item.dueDay);
    if (item.dueMonth) return `${item.dueDay ?? '-'} ${months[item.dueMonth] ?? ''}`;
    if (item.dueDay) return `Giorno ${item.dueDay}`;
    return '-';
}

function billingLabel(item: { billingPeriodMode: string; billingMonth?: number | null }) {
    return `${billingLabels[item.billingPeriodMode] ?? item.billingPeriodMode}${item.billingMonth ? ` · ${months[item.billingMonth]}` : ''}`;
}

export default async function RecurringExpenseDetailPage({params, searchParams}: {
    params: Promise<{ id: string }>;
    searchParams?: Promise<Record<string, string | string[] | undefined>>
}) {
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
    const expenseTypeLabel = expenseTypeLabels[item.expenseType] ?? 'Singola';
    const orderedCategories = orderExpenseCategories(categories);
    const orderedBanks = orderBanks(banks);
    const expensePaymentMethods = orderPaymentMethods(paymentMethods, 'EXPENSE');
    const paymentChannelName = item.paymentMethod?.name;
    const recurringDetailHref = `/recurring-expenses/${item.id}`;
    const encodedRecurringDetailHref = encodeURIComponent(`${recurringDetailHref}?${new URLSearchParams({returnTo, mobileList: '1'})}`);
    const flashMessages = {
        savedMessages: {
            created: 'Spesa ricorrente creata.',
            updated: 'Spesa ricorrente aggiornata.',
            deleted: 'Spesa ricorrente rimossa.'
        },
        errorMessages: {
            invalid: 'Controlla i dati della spesa ricorrente.',
            supplier_not_found: 'Fornitore non trovato. Aggiungilo prima con il pulsante Nuovo nel campo Esercente, poi salva la spesa ricorrente.',
            not_found: 'Spesa ricorrente non trovata.',
            in_use: 'La spesa ricorrente è collegata ad altri movimenti.'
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
            defaultSavedMessage="Operazione completata."
            defaultErrorMessage="Impossibile completare l’operazione."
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
                        <summary className="btn btn-lg btn-default btn-ghost" aria-label="Azioni spesa ricorrente" title="Azioni spesa ricorrente">
                            <span className="btn-icon"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg></span>
                        </summary>
                        <div className="recurring-detail-actions-panel">
                            <button className="btn btn-lg btn-option" type="button" data-recurring-expense-detail-edit-id={item.id}>
                                <span className="btn-icon">✎</span> Modifica
                            </button>
                            <DeleteActionButton
                                action={`/api/recurring-expenses/${item.id}?returnTo=${encodeURIComponent(returnTo)}`}
                                confirmMessage="Confermi la rimozione della spesa ricorrente? L’operazione non può essere annullata."
                                className="btn btn-lg btn-danger"><span className="btn-icon">🗑</span> Elimina
                            </DeleteActionButton>
                        </div>
                    </RecurringDetailActionsMenu>
                    <div className="recurring-detail-actions-inline">
                            <button className="btn btn-lg btn-default" type="button" data-recurring-expense-detail-edit-id={item.id}>
                                <span className="btn-icon">✎</span> Modifica
                            </button>
                            <DeleteActionButton
                                action={`/api/recurring-expenses/${item.id}?returnTo=${encodeURIComponent(returnTo)}`}
                                confirmMessage="Confermi la rimozione della spesa ricorrente? L’operazione non può essere annullata."
                                className="btn btn-lg btn-danger"><span className="btn-icon">🗑</span> Elimina
                            </DeleteActionButton>
                        </div>
                </div>
            </div>

                <MobileRecordViews kind="expense" title="Spese generate" linkLabel="Visualizza spese generate" count={item.generatedExpenses.length} summary={<>
                <div className="record-detail-action-row hidden-sm-down">
                    <div className="left-side">
                        <DetailBackButton href={returnTo}/>
                    </div>
                    <div className="right-side">
                    <RecurringStateToggle kind="expense" id={item.id} active={item.isActive} archived={Boolean(item.archivedAt)} returnTo={encodedCurrentDetailReturnTo}/>
                        <RecurringDetailActionsMenu>
                        <summary className="btn btn-lg btn-default btn-ghost" aria-label="Azioni spesa ricorrente" title="Azioni spesa ricorrente">
                            <span className="btn-icon"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg></span>
                        </summary>
                        <div className="recurring-detail-actions-panel">
                            <button className="btn btn-lg btn-default" type="button" data-recurring-expense-detail-edit-id={item.id}><span className="btn-icon">✎</span> Modifica</button>
                        <DeleteActionButton
                            action={`/api/recurring-expenses/${item.id}?returnTo=${encodeURIComponent(returnTo)}`}
                            confirmMessage="Confermi la rimozione della spesa ricorrente? L’operazione non può essere annullata."
                            className="btn btn-lg btn-danger"
                        >
                            <span className="btn-icon">🗑</span> Elimina
                        </DeleteActionButton>
                        </div>
                    </RecurringDetailActionsMenu>
                    <div className="recurring-detail-actions-inline">
                            <button className="btn btn-lg btn-default" type="button" data-recurring-expense-detail-edit-id={item.id}><span className="btn-icon">✎</span> Modifica</button>
                        <DeleteActionButton
                            action={`/api/recurring-expenses/${item.id}?returnTo=${encodeURIComponent(returnTo)}`}
                            confirmMessage="Confermi la rimozione della spesa ricorrente? L’operazione non può essere annullata."
                            className="btn btn-lg btn-danger"
                        >
                            <span className="btn-icon">🗑</span> Elimina
                        </DeleteActionButton>
                        </div>
                    </div>
                </div>

                <section className="record-detail-hero">
                    <div>
                        <div className="record-detail-title-block">
                            <p className="record-detail-kicker">
                                <span>Spesa ricorrente #{item.id}</span>
                            </p>
                            <p className="record-detail-kicker">
                                <span className={badgeClass('tone-neutral')}>{expenseTypeLabel}</span>
                                <RecurringDetailState id={item.id} active={item.isActive} archived={Boolean(item.archivedAt)} variant="badge"/>
                            </p>
                            <h1>{item.supplierId ?
                                <Link href={`/suppliers/${item.supplierId}?returnTo=${encodedCurrentDetailReturnTo}`}>{merchant}</Link> : merchant}</h1>
                            <div className="record-detail-meta-line">
                                <span>{item.category ? categoryLabel(item.category, item.category.name) : 'Senza categoria'}</span>
                                <span className="recurring-detail-description">{item.description ?? 'Spesa ricorrente senza descrizione'}</span>
                            </div>
                        </div>
                    </div>

                    <aside className="record-detail-amount-panel">
                        <div className="record-detail-amount-panel-header-row">
                            <span className="record-detail-amount-panel-header">Importo ricorrente</span>
                            {/*{item.expenseType === 'STANDARD' ? <span className={badgeClass(vatStyle.className)}>{vatStyle.label}</span> : null}*/}
                        </div>
                        <strong>{euro(item.amount.toString())}</strong>
                        <div className="record-detail-badge-row">
                            <RecurringDetailState id={item.id} active={item.isActive} archived={Boolean(item.archivedAt)} variant="summary"/>
                            <span className="badge">{cadenceLabels[item.cadence] ?? item.cadence}</span>
                        </div>
                    </aside>
                </section>

                <section className="record-detail-status-strip recurring-expense-overview">
                    <div>
                        <span>Cadenza</span>
                        <strong>{cadenceLabels[item.cadence] ?? item.cadence}</strong>
                    </div>
                    <div>
                        <span>Scadenza</span>
                        <strong>{dueLabel(item)}</strong>
                    </div>
                    <div>
                        <span>Fatturazione</span>
                        <strong>{billingLabel(item)}</strong>
                    </div>
                    <div>
                        <span>Pagamento</span>
                        <strong>{item.isAutomaticPayment ? 'Automatico' : 'Manuale'}</strong>
                    </div>
                    <div>
                        <span>Generazione</span>
                        <strong>{generationTimingLabels[item.generationTiming] ?? item.generationTiming}</strong>
                    </div>
                </section>
                <RecurringDetailState id={item.id} active={item.isActive} archived={Boolean(item.archivedAt)} variant="progress"/>

                <section className="record-detail-section">
                    <div className="record-detail-section-heading">
                        <div>
                            <div className="info-title-row"><h2>Dati ricorrenza</h2><InfoHint compactOnly title="Dati ricorrenza">Dati specifici, categoria e impostazioni della regola.</InfoHint></div><p className="muted info-hint-desktop-text">Dati specifici, categoria e impostazioni della regola.</p>
                        </div>
                    </div>
                    <div className="record-detail-status-strip recurring-expense-data">
                        <div className="recurring-expense-description-row">
                            <span>Descrizione</span>
                            <strong>{item.description ?? '-'}</strong>
                        </div>
                        <div>
                            <span>{item.expenseType === 'PAYROLL' ? 'Dipendente' : item.expenseType === 'TAX_CONTRIBUTION' ? 'Ente fiscale' : 'Fornitore'}</span>
                            <strong>{item.supplierId ?
                                <Link href={`/suppliers/${item.supplierId}?returnTo=${encodedCurrentDetailReturnTo}`}>{merchant}</Link> : merchant}</strong>
                        </div>
                        <div>
                            <span>Categoria</span>
                            <strong>{item.category ? categoryLabel(item.category, item.category.name) : 'Senza categoria'}</strong>
                        </div>
                        <div>
                            <span>Data inizio</span>
                            <strong>{dateLabel(item.startDate)}</strong>
                        </div>
                        <div>
                            <span>Data di fine</span>
                            <strong>{item.endDate ? dateLabel(item.endDate) : 'Senza scadenza'}</strong>
                        </div>
                        <div>
                            <span>Stato</span>
                            <RecurringDetailState id={item.id} active={item.isActive} archived={Boolean(item.archivedAt)} variant="text"/>
                        </div>
                        <div>
                            <span>Detrazione</span>
                            <strong>{item.isDeclared ? '✓ Si' : '✕ No' }</strong>
                            {/*<strong>{booleanBadge(item.isDeclared)}</strong>*/}
                        </div>
                        <div>
                            <span>F. elettronica</span>
                            <strong>{item.hasElectronicInvoice ? '✓ Si' : '✕ No' }</strong>
                            {/*<strong>{booleanBadge(item.hasElectronicInvoice)}</strong>*/}
                        </div>
                    </div>
                </section>

                <section className="record-detail-section">
                    <div className="record-detail-section-heading">
                        <div>
                            <div className="info-title-row"><h2>Regola di pagamento</h2><InfoHint compactOnly title="Regola di pagamento">Metodo, banca e note configurate per la ricorrenza.</InfoHint></div><p className="muted info-hint-desktop-text">Metodo, banca e note configurate per la ricorrenza.</p>
                        </div>
                    </div>
                    <div className="record-detail-status-strip recurring-expense-data">
                        <div>
                            <span>Canale pagamento</span>
                            <strong>{paymentChannelName ? `${item.paymentMethod?.icon ?? ' • '} ${paymentChannelName}` : '-'}</strong>
                        </div>
                        <div>
                            <span>Banca</span>
                            <strong>{item.bank ? `${item.bank.icon ?? ' • '} ${item.bank.name}` : '-'}</strong>
                        </div>
                        <div>
                            <span>Pagamento automatico</span>
                            <strong>{Boolean(paymentChannelName || item.bankId) ? '✓ Si' : '× No'}</strong>
                        </div>
                        <div>
                            <span>Giorno scadenza</span>
                            <strong>{dueLabel(item)}</strong>
                        </div>
                    </div>
                </section>

                <section className="record-detail-section">
                    <div className="record-detail-item record-detail-item-wide">
                        <span>Note</span>
                        <strong className="displayed-notes">{item.notes ?? '-'}</strong>
                    </div>
                </section>

                </>}>
                <section className="record-detail-section record-list-card record-list-grid recurring-generated-list">
                    <div className="record-detail-section-heading mobile-record-list-header">
                        <div>
                            <div className="info-title-row"><h2>Spese generate</h2><InfoHint compactOnly title="Spese generate">Ultime spese create da questa regola ricorrente.</InfoHint></div><p className="muted info-hint-desktop-text">Ultime spese create da questa regola ricorrente.</p>
                        </div>
                        <span className="badge">{item.generatedExpenses.length} record · {euro(generatedTotal)}</span>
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
                            mobileLabel="Spese generate mobile"
                            emptyMessage="Nessuna spesa generata da questa ricorrenza."
                        />
                    </div>
                </section>
            </MobileRecordViews>
            </article>
        </div>
    </div></RecurringStateProvider>;
}
