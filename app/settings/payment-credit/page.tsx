import {getTranslations} from 'next-intl/server';
import {settingsRights,allows} from '@/lib/access-profile';
import RegisterMethods from './RegisterMethods';
import ActionFeedbackBanner from '@/components/ActionFeedbackBanner';
import PaymentCreditRouting from './PaymentCreditRouting';
import { requireWorkspaceRole, workspaceManagementRoles } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { ensureWorkspaceDefaults, orderBanks, orderPaymentMethods, paymentCreditIconOptions } from '@/lib/workspace-defaults';
import {
  createBankAction,
  createPaymentMethodAction,
  deleteBankAction,
  deletePaymentMethodAction,
  updateCashRegisterBankRulesAction,
  updateBankAction,
  updatePaymentMethodAction
} from './actions';
import PaymentCreditCreatePanel from './PaymentCreditCreatePanel';
import PaymentCreditEditRow from './PaymentCreditEditRow';
import Link from 'next/link';
import DetailBackButton from '@/components/DetailBackButton';

function paramValue(params: Record<string, string | string[] | undefined>, key: string) {
  const value = params[key];
  return Array.isArray(value) ? value[0] : value;
}

export const dynamic = 'force-dynamic';

export default async function PaymentCreditSettingsPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const tr = await getTranslations('settings');
  const errorMessages: Record<string, string> = {
    invalid: tr('fillInTheRequiredFieldsCorrectly'),
    name_length: tr('theNameCannotExceed80Characters'),
    kind_invalid: tr('selectAValidUsage'),
    icon_invalid: tr('selectAValidIcon'),
    bank_exists: tr('aBankOrIncomingPaymentChannelWith'),
    bank_not_found: tr('bankOrIncomingPaymentChannelNotFound'),
    method_exists: tr('aMethodWithThisNameAlreadyExists'),
    method_not_found: tr('methodNotFound'),
    cash_register_invalid: tr('enableAtLeastOneMethodAndSelect'),
    cash_register_bank: tr('setAValidBankForEachRegister'),
    cash_register_rule_bank: tr('selectAValidBankForEachMethod'),
    cash_register_method_delete: tr('disableOrReplaceTheMethodOnThe'),
    cash_bank_delete: tr('theCassaSystemChannelCannotBeDeleted'),
    cash_bank_primary: tr('theCassaSystemChannelCannotBeThe'),
    fallback_delete: tr('youCanRenameTheGenericEntryIt'),
    system_delete: tr('youCanRenameTheSystemPaymentMethod'),
    method_linked: tr('thisMethodIsUsedInTheCompany'),
    in_use: tr('thisEntryIsInUseReassignThe2')
  };
  const savedMessages: Record<string, string> = {
    bank_created: tr('bankOrIncomingPaymentChannelAdded'),
    bank_updated: tr('bankOrIncomingPaymentChannelUpdated'),
    bank_deleted: tr('bankOrIncomingPaymentChannelRemoved'),
    method_created: tr('methodAdded'),
    method_updated: tr('methodUpdated'),
    method_deleted: tr('methodRemoved'),
    cash_register_updated: tr('cashRegisterMethodsUpdated'),
    cash_register_rules_updated: tr('incomingPaymentRoutingUpdated')
  };
  const kindLabels: Record<string, string> = {
    INCOME: tr('income'),
    EXPENSE: tr('expenses'),
    BOTH: tr('both')
  };
  const current = await requireWorkspaceRole(workspaceManagementRoles, '/settings/payment-credit');
  const rights=settingsRights(current.membership,'payments');
  await ensureWorkspaceDefaults(current.workspace.id);

  const configure=current.membership.accessProfileId==null || allows(current.membership,'registerSettings');
  const params = (await searchParams) ?? {};
  const requestedSection = paramValue(params, 'section');
  const section = requestedSection === 'banks' || requestedSection === 'methods' || configure && (requestedSection === 'routing' || requestedSection === 'register')
    ? requestedSection
    : null;
  const sectionTitles = {
    banks: tr('banksAndIncomingPaymentChannels'),
    methods: tr('paymentAndCollectionMethods'),
    register: tr('cashRegister'),
    routing: tr('cashRegisterRouting')
  } as const;

  const [banks, paymentMethods, workspaceSettings, salesChannels, bankRules] = await Promise.all([
    prisma.bank.findMany({
      where: { workspaceId: current.workspace.id },
      include: { _count: { select: { payments: true, recurringExpenses: true, incomeLegacyCredits: true, incomeCredits: true } } },
      orderBy: { id: 'asc' }
    }),
    prisma.paymentMethod.findMany({
      where: { workspaceId: current.workspace.id },
      include: { _count: { select: { incomePayments: true, incomeCredits: true, expensePayments: true, recurringExpenses: true } } },
      orderBy: { id: 'asc' }
    }),
    prisma.workspace.findUnique({
      where: { id: current.workspace.id },
      select: { cashRegisterPrimaryPaymentMethodId: true }
    }),
    prisma.incomeSalesChannel.findMany({
      where: { workspaceId: current.workspace.id },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }]
    }),
    prisma.cashRegisterBankRule.findMany({
      where: { workspaceId: current.workspace.id }
    })
  ]);

  const orderedBanks = orderBanks(banks);
  const bankOptions = orderedBanks.map(({id,name,icon}) => ({id,name,icon,isPrimary:current.company.primaryBankId === id}));
  const orderedMethods = orderPaymentMethods(paymentMethods);
  const routedMethods = orderedMethods.filter(method =>
    method.cashRegisterEnabled
    && method.systemRole !== 'CASH'
    && (method.kind === 'INCOME' || method.kind === 'BOTH')
  );
  const ruleBank = new Map(bankRules.map(rule => [`${rule.paymentMethodId}_${rule.salesChannelId}`, rule.bankId]));

  return <div className="grid admin-page settings-admin-page categories-settings-page payment-settings-page">
    <div className="toolbar-card">
      <div>
        <h2>{section ? sectionTitles[section] : tr('paymentsAndIncomingPayments2')}</h2>
        <p className="muted">{section
          ? tr('configureTheOptionsAvailableInTransactionsAnd')
          : tr('chooseASettingsCategory')}</p>
      </div>
      <DetailBackButton href={section ? "/settings/payment-credit" : "/settings"} />
    </div>

    <ActionFeedbackBanner searchParams={params} savedMessages={savedMessages} errorMessages={errorMessages} usageLabel={tr('linkedTransactions')}
      defaultSavedMessage={tr('settingsUpdated')} defaultErrorMessage={tr('couldNotUpdateSettings')}/>

    {!section ? <nav className="settings-category-hub" aria-label={tr('paymentAndCollectionSettings')}>
      <Link className="card settings-category-link" href="/settings/payment-credit?section=banks">
        <span className="settings-category-link-icon" aria-hidden="true">▥</span>
        <span><strong>{tr('banksAndIncomingPaymentChannels')}</strong><small>{tr('manageTheBanksAndAccountsUsedFor')}</small></span>
      </Link>
      <Link className="card settings-category-link" href="/settings/payment-credit?section=methods">
        <span className="settings-category-link-icon" aria-hidden="true">▣</span>
        <span><strong>{tr('paymentAndCollectionMethods')}</strong><small>{tr('setUpMethodsForTransactionsAndThe')}</small></span>
      </Link>
      {configure && <>
      <Link className="card settings-category-link" href="/settings/payment-credit?section=register">
        <span className="settings-category-link-icon" aria-hidden="true">▦</span>
        <span><strong>{tr('cashRegister')}</strong><small>{tr('enableMethodsAssignBanksAndChooseA')}</small></span>
      </Link>
      <Link className="card settings-category-link" href="/settings/payment-credit?section=routing">
        <span className="settings-category-link-icon" aria-hidden="true">⇄</span>
        <span><strong>{tr('cashRegisterRouting')}</strong><small>{tr('assignABankToEachCombinationOf')}</small></span>
      </Link>
      </>}
    </nav> : null}

    {section === 'banks' ? <>
    <section className="card settings-entity-list-card payment-credit-settings-card payment-banks-list-card">
      <div className="settings-entity-list-heading">
        <div>
          <h3>{tr('configuredBanksAndChannels')}</h3>
          <p className="muted">{orderedBanks.length} {tr('bankCount', {count: orderedBanks.length})}</p>
        </div>
        {rights.create && <PaymentCreditCreatePanel configure={configure} action={createBankAction} type="bank" iconOptions={paymentCreditIconOptions} />}
      </div>
      <div className="settings-entity-list payment-banks-settings-list">
      {orderedBanks.length ? orderedBanks.map(bank => {
        const usageCount = bank._count.payments + bank._count.recurringExpenses + bank._count.incomeLegacyCredits + bank._count.incomeCredits;
        return <PaymentCreditEditRow configure={configure} rights={rights} key={bank.id} iban={bank.iban} id={bank.id} name={bank.name} icon={bank.icon} kindLabel={bank.isFallback ? tr('channel') : tr('bank')} primary={!bank.isFallback && current.company.primaryBankId === bank.id} canBePrimary={!bank.isFallback} usageCount={usageCount} protectedFromDelete={bank.isFallback} iconOptions={paymentCreditIconOptions} updateAction={updateBankAction} deleteAction={deleteBankAction} />;
      }) : <p className="muted">{tr('noBanksConfigured')}</p>}
      </div>
    </section>
    </> : null}

    {section === 'methods' ? <>
    <section className="card settings-entity-list-card payment-credit-settings-card payment-methods-list-card">
      <div className="settings-entity-list-heading">
        <div>
          <h3>{tr('configuredMethods')}</h3>
          <p className="muted">{orderedMethods.length} {tr('methodCount', {count: orderedMethods.length})}</p>
        </div>
        {rights.create && <PaymentCreditCreatePanel configure={configure} action={createPaymentMethodAction} type="method" banks={bankOptions} iconOptions={paymentCreditIconOptions} />}
      </div>
      <div className="settings-entity-list payment-methods-settings-list">
      {orderedMethods.length ? orderedMethods.map(method => {
        const usageCount = method._count.incomePayments + method._count.incomeCredits + method._count.expensePayments + method._count.recurringExpenses;
        return <PaymentCreditEditRow configure={configure} rights={rights} key={method.id} id={method.id} name={method.name} icon={method.icon} kind={method.kind} kindLabel={method.isFallback ? tr('generic') : kindLabels[method.kind] ?? method.kind} usageCount={usageCount} protectedFromDelete={method.isFallback || Boolean(method.systemRole)} iconOptions={paymentCreditIconOptions} updateAction={updatePaymentMethodAction} deleteAction={deletePaymentMethodAction}
          isExpenseDefault={method.isExpenseDefault}
          isIncomeDefault={method.isIncomeDefault}
          banks={bankOptions}
          cashRegister={{
            enabled: method.cashRegisterEnabled,
            defaultBankId: method.cashRegisterDefaultBankId,
            primary: workspaceSettings?.cashRegisterPrimaryPaymentMethodId === method.id,
            cash: method.systemRole === 'CASH'
          }}/>;
      }) : <p className="muted">{tr('noMethodsConfigured')}</p>}
      </div>
    </section>
    </> : null}

    {section === 'register' && <RegisterMethods banks={bankOptions}
      primaryId={workspaceSettings?.cashRegisterPrimaryPaymentMethodId ?? null}
      methods={orderPaymentMethods(paymentMethods, 'INCOME').map(method => ({
        id:method.id, name:method.name, icon:method.icon, cash:method.systemRole === 'CASH',
        enabled:method.cashRegisterEnabled, bankId:method.cashRegisterDefaultBankId ?? current.company.primaryBankId
      }))}/>}

    {section === 'routing' && <PaymentCreditRouting banks={bankOptions} action={updateCashRegisterBankRulesAction}
      routes={routedMethods.map(method=>({
        id:method.id, name:[method.icon,method.name].filter(Boolean).join(' '),
        defaultBank:bankOptions.find(bank => bank.id === method.cashRegisterDefaultBankId)?.name ?? tr('setupRequired'),
        channels:salesChannels.map(channel=>({
          name:channel.name, icon:channel.icon,
          field:`rule_${method.id}_${channel.id}`,
          bankId:String(ruleBank.get(`${method.id}_${channel.id}`) ?? 'default')
        }))
      }))}/>}
  </div>;
}
