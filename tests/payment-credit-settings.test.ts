import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const { outputText } = ts.transpileModule(readFileSync('app/settings/payment-credit/actions.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
});

function settings() {
  const methods: Record<string, unknown>[] = [];
  const primary: number[] = [];
  const tx = {
    paymentMethod: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        methods.push(data);
        return { id: 8 };
      },
      updateMany: async () => {}
    },
    workspace: {
      update: async ({ data }: { data: { cashRegisterPrimaryPaymentMethodId: number } }) =>
        primary.push(data.cashRegisterPrimaryPaymentMethodId)
    }
  };
  const dependencies: Record<string, unknown> = {
    'next/navigation': { redirect: (url: string) => { throw new Error(url); } },
    'next/cache': { revalidatePath: () => {} },
    '@/lib/auth': { requireWorkspaceRole: async () => ({ workspace: { id: 1 } }) },
    '@/lib/workspace-defaults': { paymentCreditIconOptions: [] },
    '@/lib/prisma': { prisma: {
      paymentMethod: { findFirst: async () => null },
      bank: { findFirst: async ({ where }: { where: { workspaceId: number, id: number } }) =>
        where.workspaceId === 1 && where.id === 2 ? { id: 2 } : null },
      $transaction: (save: (client: typeof tx) => Promise<void>) => save(tx)
    } }
  };
  const actions: Record<string, (data: FormData) => Promise<void>> = {};
  runInNewContext(outputText, { exports: actions, require: (id: string) => dependencies[id] });
  const form = new FormData();
  form.set('name', 'Carta');
  form.set('kind', 'BOTH');
  form.set('cashRegisterEnabled', 'on');
  form.set('cashRegisterDefaultBankId', '2');
  form.set('cashRegisterPrimary', 'on');
  return { methods, primary, form, save: () => actions.createPaymentMethodAction(form) };
}

test('a new register method saves its bank and quick payment selection together', async () => {
  const { save, methods, primary } = settings();
  await assert.rejects(save(), /section=methods&saved=method_created/);
  assert.equal(methods[0].cashRegisterEnabled, true);
  assert.equal(methods[0].cashRegisterDefaultBankId, 2);
  assert.deepEqual(primary, [8]);
});

test('an expense-only method ignores incompatible register and income options', async () => {
  const { save, methods, primary, form } = settings();
  form.set('kind', 'EXPENSE');
  form.set('isIncomeDefault', 'on');
  await assert.rejects(save(), /section=methods&saved=method_created/);
  assert.equal(methods[0].isIncomeDefault, false);
  assert.equal(methods[0].cashRegisterEnabled, false);
  assert.equal(methods[0].cashRegisterDefaultBankId, null);
  assert.deepEqual(primary, []);
});

test('a missing or unavailable bank prevents saving a new register method', async () => {
  for (const id of ['', '9']) {
    const { save, methods, primary, form } = settings();
    form.set('cashRegisterDefaultBankId', id);
    await assert.rejects(save(), /section=methods&error=cash_register_bank/);
    assert.deepEqual(methods, []);
    assert.deepEqual(primary, []);
  }
});

function registerSettings() {
  const changes = new Map<number, any>();
  const tx = {
    bank: {findMany: async () => [{id:1,name:'Cassa'}, {id:2,name:'Banca'}, {id:3,name:'POS'}]},
    paymentMethod: {
      findMany: async () => [{id:1,systemRole:'CASH'}, {id:2}, {id:3}],
      update: async ({where, data}: any) => changes.set(where.id, data)
    },
    workspace: {update: async ({data}: any) => changes.set(0, data)}
  };
  const dependencies: Record<string, unknown> = {
    'next/navigation': {redirect: (url:string) => { throw new Error(url); }},
    'next/cache': {revalidatePath() {}},
    '@/lib/auth': {requireWorkspaceRole: async () => ({workspace:{id:5}})},
    '@/lib/workspace-defaults': {cashCreditChannelName:'Cassa'},
    '@/lib/prisma': {prisma: {$transaction: (save: Function) => save(tx)}}
  };
  const actions: Record<string, (data:FormData) => Promise<void>> = {};
  runInNewContext(outputText, {exports:actions, require:(id:string) => dependencies[id]});
  const form = new FormData();
  for (const id of ['2','3']) {
    form.append('enabled', id);
    form.set('bank_' + id, id);
  }
  form.set('quick','3');
  return {form, changes, save:() => actions.saveRegisterMethods(form)};
}

test('più metodi, banche e preferenza vengono salvati insieme, anche per solo Cash', async () => {
  const {form,changes,save} = registerSettings();
  await assert.rejects(save(), /section=register&saved=cash_register_updated/);
  for (const id of [1,2,3]) assert.equal(changes.get(id).cashRegisterDefaultBankId, id);
  assert.equal(changes.get(0).cashRegisterPrimaryPaymentMethodId, 3);
  form.delete('quick'); form.delete('enabled');
  await assert.rejects(save(), /section=register&saved=cash_register_updated/);
  assert.equal(changes.get(1).cashRegisterEnabled, true);
  assert.equal(changes.get(2).cashRegisterEnabled, false);
  assert.equal(changes.get(0).cashRegisterPrimaryPaymentMethodId, null);
});

test('il registratore rifiuta metodi, preferenze e banche estranei alla configurazione', async () => {
  for (const field of ['enabled','quick','bank_3']) {
    const {form,save} = registerSettings();
    form.set(field,'99');
    await assert.rejects(save(), /section=register&error=cash_register_/);
  }
});

test('un canale può tornare alla banca predefinita senza perdere le eccezioni degli altri', async () => {
  const calls: string[] = [];
  const prisma = {
    paymentMethod: {findMany: async () => [{id:2}]},
    incomeSalesChannel: {findMany: async () => [{id:7}, {id:8}]},
    bank: {findMany: async () => [{id:3}]},
    cashRegisterBankRule: {
      deleteMany: ({where}: any) => calls.push(`reset ${where.workspaceId}/${where.paymentMethodId}/${where.salesChannelId}`),
      upsert: ({create, update}: any) => calls.push(`set ${create.workspaceId}/${create.paymentMethodId}/${create.salesChannelId} ${update.bankId}`)
    },
    $transaction: async (operations: unknown[]) => assert.equal(operations.length, 2)
  };
  const dependencies: Record<string, unknown> = {
    'next/navigation': {redirect: (url:string) => { throw new Error(url); }},
    'next/cache': {revalidatePath() {}},
    '@/lib/auth': {requireWorkspaceRole: async () => ({workspace:{id:5}})},
    '@/lib/workspace-defaults': {},
    '@/lib/prisma': {prisma}
  };
  const actions: Record<string, (data:FormData) => Promise<void>> = {};
  runInNewContext(outputText, {exports:actions, require:(id:string) => dependencies[id]});
  const form = new FormData();
  form.set('rule_2_7', 'default');
  form.set('rule_2_8', '99');
  await assert.rejects(actions.updateCashRegisterBankRulesAction(form), /error=cash_register_rule_bank/);
  assert.deepEqual(calls, []);
  form.set('rule_2_8', '3');
  await assert.rejects(actions.updateCashRegisterBankRulesAction(form), /saved=cash_register_rules_updated/);
  assert.deepEqual(calls, ['reset 5/2/7', 'set 5/2/8 3']);
});
