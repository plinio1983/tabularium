import {allows} from '@/lib/access-profile';
import {resolveDefaultIncomeCategory} from '@/lib/income-category';
import {existingReceiptLines} from '@/lib/cash-register-lines';
import {redirect} from 'next/navigation';
import CashRegister from '@/components/CashRegister';
import CashRegisterReceiptEditEntry from '@/components/CashRegisterReceiptEditEntry';
import {requireWorkspace} from '@/lib/auth';
import {prisma} from '@/lib/prisma';
import {ensureWorkspaceDefaults, orderBanks, orderPaymentMethods} from '@/lib/workspace-defaults';
import {dateInputInTimeZone} from '@/lib/company-time';
import {pathFromUrl} from '@/lib/redirect';

export const dynamic = 'force-dynamic';

function paramValue(params: Record<string, string | string[] | undefined>, key: string) {
    const value = params[key];
    return Array.isArray(value) ? value[0] : value;
}

export default async function CashRegisterPage({searchParams}: {
    searchParams?: Promise<Record<string, string | string[] | undefined>>
}) {
    const current = await requireWorkspace('/incomes/cash-register');
    await ensureWorkspaceDefaults(current.workspace.id);
    const params = (await searchParams) ?? {};
    const editId = Number(paramValue(params, 'editId')) || null;
    const copyId = Number(paramValue(params, 'copyId')) || null;
    const returnTo = pathFromUrl(paramValue(params, 'returnTo'), editId || copyId ? '/incomes?incomeType=receipts' : '/incomes');
    const restricted = current.membership.accessProfileId != null;
    if (restricted && (editId || copyId)) redirect('/area');
    if (editId) return <CashRegisterReceiptEditEntry receiptId={editId} returnTo={returnTo}/>;
    const sourceId = editId ?? copyId;
    const [workspace, methods, banks, channels, sourceReceipt, bankRules, categories, defaultCategory] = await Promise.all([
        prisma.workspace.findUnique({
            where: {id: current.workspace.id},
            select: {cashRegisterSalesChannelId: true, cashRegisterPrimaryPaymentMethodId: true}
        }),
        prisma.paymentMethod.findMany({
            where: {
                workspaceId: current.workspace.id,
                cashRegisterEnabled: true,
                kind: {in: ['INCOME', 'BOTH']}
            }
        }),
        prisma.bank.findMany({where: {workspaceId: current.workspace.id}}),
        prisma.incomeSalesChannel.findMany({
            where: {workspaceId: current.workspace.id},
            orderBy: [{sortOrder: 'asc'}, {name: 'asc'}]
        }),
        sourceId ? prisma.income.findFirst({
            where: {id: sourceId, workspaceId: current.workspace.id, companyId: current.company.id, incomeType: 'CASH_REGISTER'}, include: {receiptLines: {orderBy: {position: 'asc'}}}
        }) : null,
        prisma.cashRegisterBankRule.findMany({
            where: {workspaceId: current.workspace.id},
            select: {paymentMethodId: true, salesChannelId: true, bankId: true}
        }),
        prisma.incomeCategory.findMany({where: {workspaceId: current.workspace.id}, orderBy: {id: 'asc'}}),
        resolveDefaultIncomeCategory(current.workspace.id)
    ]);
    if (sourceId && !sourceReceipt) redirect('/incomes?incomeType=receipts');
    if (!workspace?.cashRegisterSalesChannelId || !methods.length || !channels.length || !defaultCategory) {
        redirect('/settings/payment-credit?error=cash_register_invalid');
    }
    return <CashRegister
        categories={categories}
        defaultCategoryId={defaultCategory!.id}
        methods={orderPaymentMethods(methods, 'INCOME').map(method => ({
            id: method.id,
            name: method.name,
            icon: method.icon,
            systemRole: method.systemRole,
            defaultBankId: method.cashRegisterDefaultBankId,
            bankRules: bankRules.filter(rule => rule.paymentMethodId === method.id).map(rule => ({
                salesChannelId: rule.salesChannelId,
                bankId: rule.bankId
            }))
        }))}
        banks={orderBanks(banks).map(bank => ({id: bank.id, name: bank.name, icon: bank.icon}))}
        channels={channels.map(channel => ({
            id: channel.id,
            name: channel.name,
            icon: channel.icon
        }))}
        defaultChannelId={workspace.cashRegisterSalesChannelId}
        primaryMethodId={workspace.cashRegisterPrimaryPaymentMethodId}
        initialDate={dateInputInTimeZone(current.company.timeZone, sourceReceipt?.creditDate ?? new Date())}
        mode={editId ? 'edit' : copyId ? 'copy' : 'create'}
        returnTo={restricted ? '/area' : returnTo}
        reportHref={restricted ? allows(current.membership, 'receipts') ? '/area/receipts' : null : undefined}
        initialReceipt={sourceReceipt ? {
            id: sourceReceipt.id,
            amount: Number(sourceReceipt.amount),
            isFiscal: sourceReceipt.isFiscal,
            vatRate: Number(sourceReceipt.vatRate),
            salesChannelId: sourceReceipt.salesChannelId,
            incomeCategoryId: sourceReceipt.incomeCategoryId,
            receiptLines: existingReceiptLines(sourceReceipt),
            paymentMethodId: sourceReceipt.paymentMethodId,
            bankId: sourceReceipt.creditBankId,
            description: sourceReceipt.description
        } : null}
    />;
}
