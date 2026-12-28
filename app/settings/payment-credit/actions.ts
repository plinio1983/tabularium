'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireWorkspaceRole, workspaceManagementRoles } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { cashCreditChannelName, paymentCreditIconOptions } from '@/lib/workspace-defaults';

const settingsPath = '/settings/payment-credit';
const methodKinds = ['INCOME', 'EXPENSE', 'BOTH'] as const;

function formValue(formData: FormData, key: string) {
  return String(formData.get(key) ?? '').trim();
}

function formChecked(formData: FormData, key: string) {
  return formData.get(key) === 'on';
}

function settingsError(code: string, origin?: 'methods' | 'banks' | 'register'): never {
  const section = origin ?? (code === 'cash_register_rule_bank'
    ? 'routing'
    : code.startsWith('method_')
      || code.startsWith('cash_register_')
      || code === 'kind_invalid'
      || code === 'fallback_delete'
      || code === 'system_delete'
        ? 'methods'
        : 'banks');
  redirect(`${settingsPath}?section=${section}&error=${encodeURIComponent(code)}`);
}

function refreshPaymentCreditPages() {
  revalidatePath('/', 'layout');
}

function validateName(formData: FormData) {
  const section = formData.has('kind') ? 'methods' : 'banks';
  const name = formValue(formData, 'name');
  if (!name) settingsError('invalid',section);
  if (name.length > 80) settingsError('name_length',section);
  return name;
}

function validateKind(formData: FormData) {
  const kind = formValue(formData, 'kind') || 'BOTH';
  if (!methodKinds.includes(kind as typeof methodKinds[number])) settingsError('kind_invalid');
  return kind;
}

function validateIcon(formData: FormData) {
  const icon = formValue(formData, 'icon') || null;
  if (icon && !paymentCreditIconOptions.includes(icon as typeof paymentCreditIconOptions[number])) settingsError('icon_invalid',formData.has('kind') ? 'methods' : 'banks');
  return icon;
}

export async function createBankAction(formData: FormData) {
  const current = await requireWorkspaceRole(workspaceManagementRoles, settingsPath, 'paymentsCreate');
  const name = validateName(formData);
  const icon = validateIcon(formData);
  const primary = formChecked(formData, 'primary');
  const existing = await prisma.bank.findFirst({ where: { workspaceId: current.workspace.id, name } });
  if (existing) settingsError('bank_exists');

  await prisma.$transaction(async tx => {
    const bank = await tx.bank.create({ data: { iban: String(formData.get("iban") ?? "").trim().slice(0,64) || null, workspaceId: current.workspace.id, name, icon } });
    if (primary) {
      await tx.company.update({
        where: { id: current.company.id },
        data: { primaryBankId: bank.id }
      });
    }
  });
  refreshPaymentCreditPages();
  redirect(`${settingsPath}?section=banks&saved=bank_created`);
}

export async function updateBankAction(formData: FormData) {
  const current = await requireWorkspaceRole(workspaceManagementRoles, settingsPath, 'paymentsEdit');
  const id = Number(formValue(formData, 'id'));
  const name = validateName(formData);
  const icon = validateIcon(formData);
  const primary = formChecked(formData, 'primary');
  if (!Number.isInteger(id) || id <= 0) settingsError('invalid');

  const bank = await prisma.bank.findFirst({ where: { id, workspaceId: current.workspace.id } });
  if (!bank) settingsError('bank_not_found');
  if (primary && bank.isFallback) settingsError('cash_bank_primary');
  const duplicate = await prisma.bank.findFirst({ where: { workspaceId: current.workspace.id, name, NOT: { id } } });
  if (duplicate) settingsError('bank_exists');

  await prisma.$transaction(async tx => {
    await tx.bank.update({ where: { id }, data: { iban: formData.has("iban") ? String(formData.get("iban")).trim().slice(0,64) || null : undefined, name, icon } });
    if (primary) {
      await tx.company.update({
        where: { id: current.company.id },
        data: { primaryBankId: id }
      });
    } else {
      await tx.company.updateMany({
        where: { id: current.company.id, primaryBankId: id },
        data: { primaryBankId: null }
      });
    }
  });
  refreshPaymentCreditPages();
  redirect(`${settingsPath}?section=banks&saved=bank_updated`);
}

export async function deleteBankAction(formData: FormData) {
  const current = await requireWorkspaceRole(workspaceManagementRoles, settingsPath, 'paymentsDelete');
  const id = Number(formValue(formData, 'id'));
  if (!Number.isInteger(id) || id <= 0) settingsError('invalid');

  const bank = await prisma.bank.findFirst({
    where: { id, workspaceId: current.workspace.id },
    include: { _count: { select: { payments: true, recurringExpenses: true, incomeLegacyCredits: true, incomeCredits: true, cashRegisterPaymentMethods: true, cashRegisterBankRules: true } } }
  });
  if (!bank) settingsError('bank_not_found');
  if (bank.isFallback) settingsError('cash_bank_delete');

  const usageCount = bank._count.payments
    + bank._count.recurringExpenses
    + bank._count.incomeLegacyCredits
    + bank._count.incomeCredits
    + bank._count.cashRegisterPaymentMethods
    + bank._count.cashRegisterBankRules;
  if (usageCount > 0) redirect(`${settingsPath}?section=banks&error=in_use&usage=${usageCount}`);

  await prisma.bank.delete({ where: { id } });
  refreshPaymentCreditPages();
  redirect(`${settingsPath}?section=banks&saved=bank_deleted`);
}

async function registerBankId(formData: FormData, workspaceId: number, cash: boolean) {
  const id = Number(formValue(formData, 'cashRegisterDefaultBankId'));
  if (!cash && (!Number.isSafeInteger(id) || id <= 0)) settingsError('cash_register_bank');
  const bank = await prisma.bank.findFirst({
    where: cash ? {workspaceId, name:cashCreditChannelName} : {workspaceId,id},
    select:{id:true}
  });
  if (!bank) settingsError('cash_register_bank');
  return bank.id;
}

export async function createPaymentMethodAction(formData: FormData) {
  const current = await requireWorkspaceRole(workspaceManagementRoles, settingsPath, 'paymentsCreate');
  const name = validateName(formData);
  const kind = validateKind(formData);
  const icon = validateIcon(formData);
  const isExpenseDefault = formChecked(formData, 'isExpenseDefault') && (kind === 'EXPENSE' || kind === 'BOTH');
  const isIncomeDefault = formChecked(formData, 'isIncomeDefault') && (kind === 'INCOME' || kind === 'BOTH');
  const existing = await prisma.paymentMethod.findFirst({ where: { workspaceId: current.workspace.id, name } });
  if (existing) settingsError('method_exists');
  const cashRegisterEnabled = kind !== 'EXPENSE' && formChecked(formData,'cashRegisterEnabled');
  if (cashRegisterEnabled) await requireWorkspaceRole(workspaceManagementRoles, settingsPath, 'registerSettings');
  const cashRegisterDefaultBankId = cashRegisterEnabled ? await registerBankId(formData,current.workspace.id,false) : null;

  await prisma.$transaction(async tx => {
    if (isExpenseDefault) {
      await tx.paymentMethod.updateMany({where: {workspaceId: current.workspace.id}, data: {isExpenseDefault: false}});
    }
    if (isIncomeDefault) {
      await tx.paymentMethod.updateMany({where: {workspaceId: current.workspace.id}, data: {isIncomeDefault: false}});
    }
    const method = await tx.paymentMethod.create({
      data: { workspaceId: current.workspace.id, name, kind, icon, isExpenseDefault, isIncomeDefault, cashRegisterEnabled, cashRegisterDefaultBankId }
    });
    if (cashRegisterEnabled && formChecked(formData,'cashRegisterPrimary')) {
      await tx.workspace.update({where:{id:current.workspace.id}, data:{cashRegisterPrimaryPaymentMethodId:method.id}});
    }
  });
  refreshPaymentCreditPages();
  redirect(`${settingsPath}?section=methods&saved=method_created`);
}

export async function updatePaymentMethodAction(formData: FormData) {
  const current = await requireWorkspaceRole(workspaceManagementRoles, settingsPath, 'paymentsEdit');
  const id = Number(formValue(formData, 'id'));
  const name = validateName(formData);
  const kind = validateKind(formData);
  const icon = validateIcon(formData);
  const isExpenseDefault = formChecked(formData, 'isExpenseDefault') && (kind === 'EXPENSE' || kind === 'BOTH');
  const isIncomeDefault = formChecked(formData, 'isIncomeDefault') && (kind === 'INCOME' || kind === 'BOTH');
  if (!Number.isInteger(id) || id <= 0) settingsError('invalid', 'methods');

  const method = await prisma.paymentMethod.findFirst({ where: { id, workspaceId: current.workspace.id } });
  if (!method) settingsError('method_not_found');
  if (kind === 'EXPENSE' && await prisma.companyReceivingMethod.count({where:{paymentMethodId:id}})) settingsError('method_linked');
  const duplicate = await prisma.paymentMethod.findFirst({ where: { workspaceId: current.workspace.id, name, NOT: { id } } });
  if (duplicate) settingsError('method_exists');

  const cashRegisterManaged = formData.get('cashRegisterManaged') === '1';
  if (cashRegisterManaged || formChecked(formData,'cashRegisterPrimary')) {
    await requireWorkspaceRole(workspaceManagementRoles, settingsPath, 'registerSettings');
  }
  if (!cashRegisterManaged && method.cashRegisterEnabled && kind==='EXPENSE') settingsError('kind_invalid');
  if (method.systemRole === 'CASH' && kind === 'EXPENSE') settingsError('kind_invalid');
  const cashRegisterEnabled = method.systemRole === 'CASH' || formData.get('cashRegisterEnabled') === 'on' && (kind === 'INCOME' || kind === 'BOTH');
  const makePrimary = formData.get('cashRegisterPrimary') === 'on' && cashRegisterEnabled && method.systemRole !== 'CASH';
  const cashRegisterDefaultBankId = cashRegisterManaged && cashRegisterEnabled
    ? await registerBankId(formData,current.workspace.id,method.systemRole === 'CASH') : null;

  const workspace = cashRegisterManaged ? await prisma.workspace.findUnique({
    where: {id: current.workspace.id},
    select: {cashRegisterPrimaryPaymentMethodId: true}
  }) : null;
  let replacementPrimaryId: number | null | undefined;
  if (makePrimary) replacementPrimaryId = id;
  else if (workspace?.cashRegisterPrimaryPaymentMethodId === id && !makePrimary) {
    const replacement = await prisma.paymentMethod.findFirst({
      where: {workspaceId: current.workspace.id, id: {not: id}, cashRegisterEnabled: true,
        OR: [{systemRole: null}, {systemRole: {not: 'CASH'}}], kind: {in: ['INCOME', 'BOTH']}},
      orderBy: {id: 'asc'}
    });
    replacementPrimaryId = replacement?.id ?? null;
  }

  await prisma.$transaction(async tx => {
    if (isExpenseDefault) {
      await tx.paymentMethod.updateMany({where: {workspaceId: current.workspace.id, id: {not: id}}, data: {isExpenseDefault: false}});
    }
    if (isIncomeDefault) {
      await tx.paymentMethod.updateMany({where: {workspaceId: current.workspace.id, id: {not: id}}, data: {isIncomeDefault: false}});
    }
    await tx.paymentMethod.update({
      where: { id },
      data: {
        name, kind, icon, isExpenseDefault, isIncomeDefault,
        ...(cashRegisterManaged ? {cashRegisterEnabled, cashRegisterDefaultBankId} : {})
      }
    });
    if (replacementPrimaryId !== undefined) {
      await tx.workspace.update({
        where: {id: current.workspace.id},
        data: {cashRegisterPrimaryPaymentMethodId: replacementPrimaryId}
      });
    }
  });
  refreshPaymentCreditPages();
  redirect(`${settingsPath}?section=methods&saved=method_updated`);
}

export async function deletePaymentMethodAction(formData: FormData) {
  const current = await requireWorkspaceRole(workspaceManagementRoles, settingsPath, 'paymentsDelete');
  const id = Number(formValue(formData, 'id'));
  if (!Number.isInteger(id) || id <= 0) settingsError('invalid', 'methods');

  const method = await prisma.paymentMethod.findFirst({
    where: { id, workspaceId: current.workspace.id },
    include: { _count: { select: { incomePayments: true, incomeCredits: true, expensePayments: true, recurringExpenses: true, cashRegisterPrimaryForWorkspaces: true } } }
  });
  if (!method) settingsError('method_not_found');
  if (method.isFallback) settingsError('fallback_delete');
  if (await prisma.companyReceivingMethod.count({where:{paymentMethodId:id}})) settingsError('method_linked');
  if (method.systemRole) settingsError('system_delete');
  if (method.cashRegisterEnabled || method._count.cashRegisterPrimaryForWorkspaces) settingsError('cash_register_method_delete');

  const usageCount = method._count.incomePayments + method._count.incomeCredits + method._count.expensePayments + method._count.recurringExpenses;
  if (usageCount > 0) redirect(`${settingsPath}?section=methods&error=in_use&usage=${usageCount}`);

  await prisma.paymentMethod.delete({ where: { id } });
  refreshPaymentCreditPages();
  redirect(`${settingsPath}?section=methods&saved=method_deleted`);
}

export async function updateCashRegisterBankRulesAction(formData: FormData) {
  const current = await requireWorkspaceRole(workspaceManagementRoles, settingsPath, 'registerSettings');
  const [methods, channels, banks] = await Promise.all([
    prisma.paymentMethod.findMany({
      where: {
        workspaceId: current.workspace.id,
        cashRegisterEnabled: true,
        kind: { in: ['INCOME', 'BOTH'] },
        OR: [{ systemRole: null }, { systemRole: { not: 'CASH' } }]
      },
      select: { id: true }
    }),
    prisma.incomeSalesChannel.findMany({
      where: { workspaceId: current.workspace.id },
      select: { id: true }
    }),
    prisma.bank.findMany({
      where: { workspaceId: current.workspace.id },
      select: { id: true }
    })
  ]);
  const bankIds = new Set(banks.map(bank => bank.id));
  const rules = methods.flatMap(method => channels.map(channel => {
    const value = formValue(formData, `rule_${method.id}_${channel.id}`);
    const bankId = value === 'default' ? null : Number(value);
    if (bankId !== null && !bankIds.has(bankId)) settingsError('cash_register_rule_bank');
    return { paymentMethodId: method.id, salesChannelId: channel.id, bankId };
  }));

  await prisma.$transaction(rules.map(({bankId, ...pair}) => {
    const key = {workspaceId:current.workspace.id, ...pair};
    if (bankId === null) return prisma.cashRegisterBankRule.deleteMany({where:key});
    return prisma.cashRegisterBankRule.upsert({
      where: {workspaceId_paymentMethodId_salesChannelId:key},
      update: {bankId}, create: {...key, bankId}
    });
  }));

  refreshPaymentCreditPages();
  redirect(`${settingsPath}?section=routing&saved=cash_register_rules_updated`);
}

export async function saveRegisterMethods(formData: FormData) {
  const {workspace} = await requireWorkspaceRole(workspaceManagementRoles, settingsPath, 'registerSettings');
  const workspaceId = workspace.id;
  const ids = new Set(formData.getAll('enabled').map(Number));
  const quick = Number(formData.get('quick'));
  await prisma.$transaction(async tx => {
    const methods = await tx.paymentMethod.findMany({
      where: {workspaceId, kind: {in: ['INCOME', 'BOTH']}},
      select: {id:true, systemRole:true, cashRegisterEnabled:true, cashRegisterDefaultBankId:true}
    });
    const banks = await tx.bank.findMany({where:{workspaceId}, select:{id:true, name:true}});
    const cashBank = banks.find(bank => bank.name === cashCreditChannelName);
    const selected = methods.filter(method => method.systemRole !== 'CASH' && ids.has(method.id));
    if (!cashBank || !methods.some(method => method.systemRole === 'CASH') ||
        selected.length !== ids.size || (ids.size ? !ids.has(quick) : formData.has('quick'))) {
      settingsError('cash_register_invalid', 'register');
    }
    const bankIds = new Set(banks.map(bank => bank.id));
    for (const method of methods) {
      const cash = method.systemRole === 'CASH';
      const enabled = cash || ids.has(method.id);
      const bankId = cash ? cashBank.id : enabled ? Number(formData.get(`bank_${method.id}`)) : null;
      if (enabled && (!bankId || !bankIds.has(bankId))) settingsError('cash_register_bank', 'register');
      if (enabled === method.cashRegisterEnabled && bankId === method.cashRegisterDefaultBankId) continue;
      await tx.paymentMethod.update({where:{workspaceId, id:method.id},
        data:{cashRegisterEnabled:enabled, cashRegisterDefaultBankId:bankId}});
    }
    await tx.workspace.update({where:{id:workspaceId}, data:{cashRegisterPrimaryPaymentMethodId:quick || null}});
  });
  refreshPaymentCreditPages();
  redirect(`${settingsPath}?section=register&saved=cash_register_updated`);
}
