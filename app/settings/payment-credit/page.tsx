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

const errorMessages: Record<string, string> = {
  invalid: 'Compila correttamente i campi richiesti.',
  name_length: 'Il nome deve essere lungo al massimo 80 caratteri.',
  kind_invalid: 'Seleziona un uso valido.',
  icon_invalid: 'Seleziona un’icona valida.',
  bank_exists: 'Esiste già una banca/canale accredito con questo nome.',
  bank_not_found: 'Banca/canale accredito non trovato.',
  method_exists: 'Esiste già un metodo con questo nome.',
  method_not_found: 'Metodo non trovato.',
  cash_register_invalid: 'Abilita almeno un metodo e seleziona il metodo principale.',
  cash_register_bank: 'Imposta una banca valida per ogni metodo del registratore.',
  cash_register_rule_bank: 'Seleziona una banca valida per ogni combinazione di metodo e canale.',
  cash_register_method_delete: 'Disabilita o sostituisci il metodo nel registratore prima di eliminarlo.',
  cash_bank_delete: 'Il canale di sistema Cassa non può essere eliminato.',
  cash_bank_primary: 'Il canale di sistema Cassa non può essere impostato come banca principale.',
  fallback_delete: 'Il valore generico non può essere eliminato, ma puoi modificarne il nome.',
  system_delete: 'Il metodo di pagamento di sistema non può essere eliminato, ma puoi modificarne il nome.',
  method_linked: 'Metodo utilizzato nei dati aziendali. Rimuovi prima le coordinate associate.',
  in_use: 'Valore usato da movimenti esistenti: riassegnali prima di rimuoverlo.'
};

const savedMessages: Record<string, string> = {
  bank_created: 'Banca/canale accredito aggiunto.',
  bank_updated: 'Banca/canale accredito aggiornato.',
  bank_deleted: 'Banca/canale accredito rimosso.',
  method_created: 'Metodo aggiunto.',
  method_updated: 'Metodo aggiornato.',
  method_deleted: 'Metodo rimosso.',
  cash_register_updated: 'Metodi del registratore di cassa aggiornati.',
  cash_register_rules_updated: 'Instradamento degli accrediti aggiornato.'
};

const kindLabels: Record<string, string> = {
  INCOME: 'Incassi',
  EXPENSE: 'Spese',
  BOTH: 'Entrambi'
};

function paramValue(params: Record<string, string | string[] | undefined>, key: string) {
  const value = params[key];
  return Array.isArray(value) ? value[0] : value;
}

export const dynamic = 'force-dynamic';

export default async function PaymentCreditSettingsPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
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
    banks: 'Banche e canali di accredito',
    methods: 'Metodi di pagamento e accredito',
    register: 'Registratore di cassa',
    routing: 'Instradamento registratore di cassa'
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
        <h2>{section ? sectionTitles[section] : 'Pagamento e Accredito'}</h2>
        <p className="muted">{section
          ? 'Configura i valori utilizzati nei movimenti e nel registratore di cassa.'
          : 'Seleziona la categoria di impostazioni da visualizzare.'}</p>
      </div>
      <DetailBackButton href={section ? "/settings/payment-credit" : "/settings"} />
    </div>

    <ActionFeedbackBanner searchParams={params} savedMessages={savedMessages} errorMessages={errorMessages} usageLabel="Movimenti collegati"
      defaultSavedMessage="Configurazione aggiornata." defaultErrorMessage="Impossibile aggiornare la configurazione."/>

    {!section ? <nav className="settings-category-hub" aria-label="Sezioni Pagamento e Accredito">
      <Link className="card settings-category-link" href="/settings/payment-credit?section=banks">
        <span className="settings-category-link-icon" aria-hidden="true">▥</span>
        <span><strong>Banche e canali di accredito</strong><small>Gestisci banche e conti usati per accrediti e pagamenti.</small></span>
      </Link>
      <Link className="card settings-category-link" href="/settings/payment-credit?section=methods">
        <span className="settings-category-link-icon" aria-hidden="true">▣</span>
        <span><strong>Metodi di pagamento e accredito</strong><small>Configura i metodi disponibili nei movimenti e nel registratore.</small></span>
      </Link>
      {configure && <>
      <Link className="card settings-category-link" href="/settings/payment-credit?section=register">
        <span className="settings-category-link-icon" aria-hidden="true">▦</span>
        <span><strong>Registratore di cassa</strong><small>Abilita i metodi, associa le banche e scegli il pagamento rapido.</small></span>
      </Link>
      <Link className="card settings-category-link" href="/settings/payment-credit?section=routing">
        <span className="settings-category-link-icon" aria-hidden="true">⇄</span>
        <span><strong>Instradamento registratore di cassa</strong><small>Associa una banca a ogni coppia metodo e canale di vendita.</small></span>
      </Link>
      </>}
    </nav> : null}

    {section === 'banks' ? <>
    <section className="card settings-entity-list-card payment-credit-settings-card payment-banks-list-card">
      <div className="settings-entity-list-heading">
        <div>
          <h3>Banche e canali configurati</h3>
          <p className="muted">{orderedBanks.length} {orderedBanks.length === 1 ? 'elemento' : 'elementi'}</p>
        </div>
        {rights.create && <PaymentCreditCreatePanel configure={configure} action={createBankAction} type="bank" iconOptions={paymentCreditIconOptions} />}
      </div>
      <div className="settings-entity-list payment-banks-settings-list">
      {orderedBanks.length ? orderedBanks.map(bank => {
        const usageCount = bank._count.payments + bank._count.recurringExpenses + bank._count.incomeLegacyCredits + bank._count.incomeCredits;
        return <PaymentCreditEditRow configure={configure} rights={rights} key={bank.id} iban={bank.iban} id={bank.id} name={bank.name} icon={bank.icon} kindLabel={bank.isFallback ? 'Canale' : 'Banca'} primary={!bank.isFallback && current.company.primaryBankId === bank.id} canBePrimary={!bank.isFallback} usageCount={usageCount} protectedFromDelete={bank.isFallback} iconOptions={paymentCreditIconOptions} updateAction={updateBankAction} deleteAction={deleteBankAction} />;
      }) : <p className="muted">Nessuna banca configurata.</p>}
      </div>
    </section>
    </> : null}

    {section === 'methods' ? <>
    <section className="card settings-entity-list-card payment-credit-settings-card payment-methods-list-card">
      <div className="settings-entity-list-heading">
        <div>
          <h3>Metodi configurati</h3>
          <p className="muted">{orderedMethods.length} {orderedMethods.length === 1 ? 'metodo' : 'metodi'}</p>
        </div>
        {rights.create && <PaymentCreditCreatePanel configure={configure} action={createPaymentMethodAction} type="method" banks={bankOptions} iconOptions={paymentCreditIconOptions} />}
      </div>
      <div className="settings-entity-list payment-methods-settings-list">
      {orderedMethods.length ? orderedMethods.map(method => {
        const usageCount = method._count.incomePayments + method._count.incomeCredits + method._count.expensePayments + method._count.recurringExpenses;
        return <PaymentCreditEditRow configure={configure} rights={rights} key={method.id} id={method.id} name={method.name} icon={method.icon} kind={method.kind} kindLabel={method.isFallback ? 'Generico' : kindLabels[method.kind] ?? method.kind} usageCount={usageCount} protectedFromDelete={method.isFallback || Boolean(method.systemRole)} iconOptions={paymentCreditIconOptions} updateAction={updatePaymentMethodAction} deleteAction={deletePaymentMethodAction}
          isExpenseDefault={method.isExpenseDefault}
          isIncomeDefault={method.isIncomeDefault}
          banks={bankOptions}
          cashRegister={{
            enabled: method.cashRegisterEnabled,
            defaultBankId: method.cashRegisterDefaultBankId,
            primary: workspaceSettings?.cashRegisterPrimaryPaymentMethodId === method.id,
            cash: method.systemRole === 'CASH'
          }}/>;
      }) : <p className="muted">Nessun metodo configurato.</p>}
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
        defaultBank:bankOptions.find(bank => bank.id === method.cashRegisterDefaultBankId)?.name ?? 'Da configurare',
        channels:salesChannels.map(channel=>({
          name:channel.name, icon:channel.icon,
          field:`rule_${method.id}_${channel.id}`,
          bankId:String(ruleBank.get(`${method.id}_${channel.id}`) ?? 'default')
        }))
      }))}/>}
  </div>;
}
