import {receiptScope} from '@/lib/access-profile';
import {NextResponse} from 'next/server';
import {prisma} from '@/lib/prisma';
import {getWorkspaceApiAccess, workspaceOperationalRoles} from '@/lib/auth';
import {existingReceiptLines} from '@/lib/cash-register-lines';
import {orderBanks, orderPaymentMethods} from '@/lib/workspace-defaults';

export async function GET(_request: Request, {params}: {params: Promise<{id: string}>}) {
  const access = await getWorkspaceApiAccess(workspaceOperationalRoles, 'receiptEdit');
  if (!access.ok) return NextResponse.json({error: access.error}, {status: access.status});
  const {workspace, company} = access.current;
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({error: 'ID non valido'}, {status: 400});
  const receipt = await prisma.income.findFirst({where: {id, workspaceId: workspace.id, companyId: company.id, incomeType: 'CASH_REGISTER', ...receiptScope(access.current,'receiptEdit')},
    include: {receiptLines: {orderBy: {position: 'asc'}}}});
  if (!receipt) return NextResponse.json({error: 'Scontrino non trovato'}, {status: 404});
  const [methods, banks, channels, rules] = await Promise.all([
    prisma.paymentMethod.findMany({where: {workspaceId: workspace.id, OR: [{cashRegisterEnabled: true, kind: {in: ['INCOME', 'BOTH']}}, {id: receipt.paymentMethodId}]}}),
    prisma.bank.findMany({where: {workspaceId: workspace.id}}),
    prisma.incomeSalesChannel.findMany({where: {workspaceId: workspace.id}, orderBy: [{sortOrder: 'asc'}, {name: 'asc'}]}),
    prisma.cashRegisterBankRule.findMany({where: {workspaceId: workspace.id}, select: {paymentMethodId: true, salesChannelId: true, bankId: true}}),
  ]);
  return NextResponse.json({receipt: {id: receipt.id, creditDate: receipt.creditDate.toISOString(), description: receipt.description,
    salesChannelId: receipt.salesChannelId, incomeCategoryId: receipt.incomeCategoryId, paymentMethodId: receipt.paymentMethodId,
    bankId: receipt.creditBankId, lines: existingReceiptLines(receipt)},
    methods: orderPaymentMethods(methods, 'INCOME').map(method => ({id: method.id, name: method.name, icon: method.icon,
      enabled: method.cashRegisterEnabled && ['INCOME', 'BOTH'].includes(method.kind), systemRole: method.systemRole,
      defaultBankId: method.cashRegisterDefaultBankId, bankRules: rules.filter(rule => rule.paymentMethodId === method.id)})),
    banks: orderBanks(banks).map(bank => ({id: bank.id, name: bank.name, icon: bank.icon})),
    channels: channels.map(channel => ({id: channel.id, name: channel.name, icon: channel.icon})),
  }, {headers: {'Cache-Control': 'no-store'}});
}
