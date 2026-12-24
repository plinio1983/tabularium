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
