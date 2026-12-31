import {getTranslations} from 'next-intl/server';
import {recurringIncomeWhere} from '@/lib/recurring-search';
import BackTrigger from '@/components/BackTrigger';
import InfoHint from '@/components/InfoHint';
import RecurringStateProvider from '@/components/RecurringStateProvider';
import {prisma} from '@/lib/prisma';
import {requireWorkspace} from '@/lib/auth';
import ActionFeedbackBanner from '@/components/ActionFeedbackBanner';
import NewIncomePanel from '@/components/NewIncomePanel';
import RecurringIncomesList from '@/components/RecurringIncomesList';
import RecurringIncomeEditModal from '@/components/RecurringIncomeEditModal';
import {orderBanks, orderPaymentMethods} from '@/lib/workspace-defaults';
import {stripFlashRecord} from '@/lib/flash';

export default async function RecurringIncomesPage({searchParams}: {
    searchParams?: Promise<Record<string, string | string[] | undefined>>
}) {
    const tr = await getTranslations('records');
    const current = await requireWorkspace('/recurring-incomes');
    const query = (await searchParams) ?? {};
    const filters = stripFlashRecord(query);
    const workspaceId = current.workspace.id;
    const [items, channels, customers, rawMethods, rawBanks] = await Promise.all([
        prisma.recurringIncome.findMany({
            where: recurringIncomeWhere(filters, workspaceId, current.company.id),
            include: {customer: true, salesChannel: true, paymentMethod: true, bank: true},
            orderBy: [{isActive: 'desc'}, {startDate: 'asc'}]
        }),
        prisma.incomeSalesChannel.findMany({where: {workspaceId}, orderBy: [{sortOrder: 'asc'}, {name: 'asc'}]}),
        prisma.customer.findMany({where: {workspaceId}, orderBy: {businessName: 'asc'}}),
        prisma.paymentMethod.findMany({where: {workspaceId}}),
        prisma.bank.findMany({where: {workspaceId}})
    ]);
    const methods = orderPaymentMethods(rawMethods, 'INCOME');
    const banks = orderBanks(rawBanks);
    return <RecurringStateProvider><div className="grid recurring-incomes-page-content"><NewIncomePanel showToolbar={false} banks={banks.map(bank => ({
        ...bank,
        isPrimary: bank.id === current.company.primaryBankId
    }))} paymentMethods={methods} salesChannels={channels} customers={customers}/>
        <div className="toolbar-card record-toolbar-card">
            <div><div className="info-title-row"><h2>{tr('recurringIncome')}</h2><InfoHint compactOnly title={tr('recurringIncome')}>{tr('manageRulesThatGenerateIncomePeriodically')}</InfoHint></div><p className="muted info-hint-desktop-text">{tr('manageRulesThatGenerateIncomePeriodically')}</p></div>
            <div className="toolbar-actions record-toolbar-actions">
                <BackTrigger href="/incomes">{tr('incomeList')}</BackTrigger>
                <button className="btn btn-lg btn-secondary" type="button" data-income-new data-income-new-type="recurring"><span className="btn-icon btn-icon-add">＋</span>{tr('recurringIncome3')}</button>
            </div>
        </div>
        <ActionFeedbackBanner searchParams={query} savedMessages={{activated: tr('recurrencesEnabled'), deactivated: tr('recurrencesDisabled'),
            created: tr('recurringIncomeCreated'), deleted: tr('recurringIncomeDeleted'),
            updated: tr('recurringIncomeUpdated'), bulk_updated: tr('recurringIncomeUpdated2'), bulk_deleted: tr('recurringIncomeDisabled')
        }} errorMessages={{invalid_state: tr('unableToChangeStatusCheckYourSelection'), invalid: tr('checkTheDetailsEntered'), not_found: tr('recurringIncomeNotFound')}}/>
        <RecurringIncomeEditModal items={items.map(({customer, salesChannel, paymentMethod, bank, ...item}) => ({...item, amount: item.amount.toString(), vatRate: item.vatRate.toString()}))}
            channels={channels} customers={customers} methods={methods} banks={banks}>
            <RecurringIncomesList items={items} filters={filters} channels={channels} methods={methods} banks={banks}/>
        </RecurringIncomeEditModal>
    </div></RecurringStateProvider>;
}
