import {getTranslations} from 'next-intl/server';
import {copyProforma} from '@/lib/proforma';
import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import IncomeCreationSwitcher from '@/components/IncomeCreationSwitcher';
import { requireWorkspace } from '@/lib/auth';
import { orderBanks, orderPaymentMethods } from '@/lib/workspace-defaults';
import { clampDateToToday, clampPeriodToCurrentMonth } from '@/lib/copy-dates';

export default async function NewIncomePage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const tr = await getTranslations('records');
  const current = await requireWorkspace('/incomes/new');
  const params = (await searchParams) ?? {};
  const copyIdValue = Array.isArray(params.copyId) ? params.copyId[0] : params.copyId;
  const rawReturnTo = Array.isArray(params.returnTo) ? params.returnTo[0] : params.returnTo;
  const returnTo = rawReturnTo && rawReturnTo.startsWith('/') ? rawReturnTo : '/incomes';
  const encodedReturnTo = encodeURIComponent(returnTo);
  const copyId = copyIdValue ? Number(copyIdValue) : null;
  const requestedType = (Array.isArray(params.type) ? params.type[0] : params.type) === 'recurring' ? 'recurring' : 'single';
  const [copyIncome, banks, paymentMethods, salesChannels, customers] = await Promise.all([
    copyId ? prisma.income.findFirst({ where: { id: copyId, workspaceId: current.workspace.id, companyId: current.company.id } }) : null,
    prisma.bank.findMany({ where: { workspaceId: current.workspace.id } }),
    prisma.paymentMethod.findMany({ where: { workspaceId: current.workspace.id } }),
    prisma.incomeSalesChannel.findMany({ where: { workspaceId: current.workspace.id }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] }),
    prisma.customer.findMany({ where: { workspaceId: current.workspace.id }, orderBy: { businessName: 'asc' } })
  ]);
  const orderedBanks = orderBanks(banks);
  const incomePaymentMethods = orderPaymentMethods(paymentMethods, 'INCOME');
  const copyBillingPeriod = copyIncome ? clampPeriodToCurrentMonth(copyIncome.billingMonth, copyIncome.billingYear) : null;

  return <div className="modal-page-wrap">
    <div className="modal-card modal-card-wide modal-page-card income-wizard-page-card">
    <div className="toolbar-card modal-toolbar-card">
      <div>
        <h2>{copyIncome ? tr('copyIncome', {v0: copyIncome.id}) : requestedType === 'recurring' ? tr('newRecurringEntry') : tr('newIncome')}</h2>
        <p className="muted">{copyIncome ? tr('detailsArePrefilledYouCanEditThem') : requestedType === 'recurring' ? tr('setUpNewRecurringIncome') : tr('enterNewIncome')}</p>
      </div>
      <Link data-page-transition="backward" className="btn btn-lg btn-default" href={returnTo}><span className="btn-icon">×</span> {tr('cancel')}</Link>
    </div>
    <IncomeCreationSwitcher
      skipTypeStep={Boolean(copyIncome)}
      initialIncome={copyIncome ? {
        proforma: copyProforma(copyIncome.proforma),
        customerId: copyIncome.customerId,
        salesChannelId: copyIncome.salesChannelId,
        orderDate: clampDateToToday(copyIncome.orderDate ?? copyIncome.creditDate),
        dueDate: clampDateToToday(copyIncome.dueDate ?? copyIncome.orderDate ?? copyIncome.creditDate),
        amount: copyIncome.amount.toString(),
        paymentMethodId: copyIncome.paymentMethodId,
        creditBankId: copyIncome.creditBankId,
        creditDate: clampDateToToday(copyIncome.creditDate),
        billingMonth: copyBillingPeriod?.month,
        billingYear: copyBillingPeriod?.year,
        isFiscal: copyIncome.isFiscal,
        invoiceStatus: copyIncome.invoiceStatus,
        vatRate: copyIncome.vatRate.toString(),
        notes: copyIncome.notes,
      } : undefined}
      incomeAction={`/api/incomes?returnTo=${encodedReturnTo}`}
      recurringAction={`/api/recurring-incomes?returnTo=${encodedReturnTo}`}
      initialType={copyIncome ? 'single' : requestedType}
      title={copyIncome ? tr('newIncomeFromCopy') : tr('newIncome')}
      cancelHref={returnTo}
      submitLabel={copyIncome ? tr('createCopiedIncome') : tr('saveIncome')}
      banks={orderedBanks.map(bank => ({ id: bank.id, name: bank.name, icon: bank.icon, isFallback: bank.isFallback, isPrimary: bank.id === current.company.primaryBankId }))}
      paymentMethods={incomePaymentMethods.map(method => ({ id: method.id, name: method.name, icon: method.icon, kind: method.kind, isFallback: method.isFallback, isIncomeDefault: method.isIncomeDefault }))}
      salesChannels={salesChannels}
      customers={customers}
    />
    </div>
  </div>;
}
