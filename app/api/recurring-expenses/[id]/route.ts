import {requiresNewScheduleStart} from '@/lib/recurring-cadence';
import {OptionalPayrollMoneyFromForm} from '@/lib/payroll-money-schema';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { z } from 'zod';
import { getWorkspaceApiAccess, workspaceOperationalRoles } from '@/lib/auth';
import { appendFlash } from '@/lib/flash';
import { pathFromUrl, redirectToPath } from '@/lib/redirect';
import { SupplierReferenceError, resolveExistingSupplierReference } from '@/lib/supplier-reference';
import { writeAuditLog } from '@/lib/audit';
import {dateInputInTimeZone} from '@/lib/company-time';

const BooleanFromForm = z.preprocess((value) => value === true || value === 'true' || value === 'on' || value === '1', z.boolean());

const RecurringExpenseSchema = z.object({
  expenseType: z.enum(['STANDARD', 'TAX_CONTRIBUTION', 'PAYROLL']).default('STANDARD'),
  startDate: z.string().min(1),
  endDate: z.string().optional().transform(value => value || null),
  cadence: z.enum(['WEEKLY', 'MONTHLY', 'EVERY_2_MONTHS', 'EVERY_3_MONTHS', 'EVERY_6_MONTHS', 'YEARLY', 'EVERY_2_YEARS']),
  dueDay: z.coerce.number().min(1).max(31).optional().nullable(),
  dueMonth: z.coerce.number().min(1).max(12).optional().nullable(),
  generationTiming: z.enum(['FIRST_OF_MONTH', 'DAYS_7_BEFORE', 'DAYS_10_BEFORE', 'DAYS_15_BEFORE', 'DAYS_30_BEFORE', 'ON_DUE_DATE']).default('FIRST_OF_MONTH'),
  isAutomaticPayment: BooleanFromForm.default(false),
  billingPeriodMode: z.enum(['SAME_MONTH', 'NEXT_MONTH', 'CUSTOM_MONTH']).default('SAME_MONTH'),
  billingMonth: z.coerce.number().min(1).max(12).optional().nullable(),
  merchant: z.string().optional().default(''),
  supplierId: z.coerce.number().optional().nullable(),
  categoryId: z.coerce.number().optional().nullable(),
  description: z.string().min(1),
  amount: z.coerce.number().nonnegative(),
  vatRate: z.coerce.number().default(22),
  isDeclared: BooleanFromForm.default(false),
  hasElectronicInvoice: BooleanFromForm.default(false),
  paymentMethodId: z.coerce.number().optional().nullable(),
  bankId: z.coerce.number().optional().nullable(),
  notes: z.string().optional(),
  taxAuthorityId: z.coerce.number().positive().optional().nullable(),
  employeeId: z.coerce.number().positive().optional().nullable(),
  payrollNetAmount: OptionalPayrollMoneyFromForm,
  payrollExtraCompensation: OptionalPayrollMoneyFromForm,
  payrollGrossAmount: OptionalPayrollMoneyFromForm,
  payrollEmployerCost: OptionalPayrollMoneyFromForm,
  payrollPeriodMode: z.enum(['FULL_MONTH', 'DAY_RANGE']).optional().nullable(),
  payrollPeriodMonthOffset: z.coerce.number().int().min(-1).max(1).optional().nullable(),
  payrollPeriodStartDay: z.coerce.number().min(1).max(31).optional().nullable(),
  payrollPeriodEndDay: z.coerce.number().min(1).max(31).optional().nullable(),
  affectsFiscalProfit: BooleanFromForm.default(false)
}).superRefine((data, context) => {
  if (data.cadence === 'WEEKLY' && (!Number.isInteger(data.dueDay) || !data.dueDay || data.dueDay > 7)) context.addIssue({code: 'custom', path: ['dueDay'], message: 'Seleziona un giorno della settimana valido'});
  if (data.endDate && data.endDate < data.startDate) context.addIssue({code: 'custom', path: ['endDate'], message: 'La data di fine non può precedere la data iniziale'});
  if (data.expenseType === 'STANDARD' && !data.supplierId) context.addIssue({code: 'custom', path: ['supplierId'], message: 'Seleziona un fornitore'});
  if (data.expenseType === 'TAX_CONTRIBUTION' && !data.taxAuthorityId) context.addIssue({code: 'custom', path: ['taxAuthorityId'], message: 'Seleziona un ente fiscale'});
  if (data.expenseType === 'PAYROLL' && !data.employeeId) context.addIssue({code: 'custom', path: ['employeeId'], message: 'Seleziona un dipendente'});
});

function safePath(value: string | null, fallback: string, requestUrl: string) {
  return pathFromUrl(value, fallback);
}

function redirectTarget(request: Request, fallback: string) {
  const requestUrl = request.url;
  const explicitReturnTo = new URL(requestUrl).searchParams.get('returnTo');
  return safePath(explicitReturnTo, fallback, requestUrl);
}

async function resolveCategoryId(categoryId: number | null | undefined, workspaceId: number) {
  if (!categoryId) return null;
  const category = await prisma.expenseCategory.findFirst({ where: { id: categoryId, workspaceId } });
  if (!category) throw new Error('Categoria non valida');
  return category.id;
}

async function resolvePaymentMethod(paymentMethodId: number | null | undefined, workspaceId: number) {
  if (!paymentMethodId) return null;
  const method = await prisma.paymentMethod.findFirst({ where: { id: paymentMethodId, workspaceId } });
  if (!method) throw new Error('Metodo pagamento non valido');
  return method;
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await getWorkspaceApiAccess(workspaceOperationalRoles);
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
  const current = access.current;
  const wantsJson = request.headers.get('accept')?.includes('application/json') || request.headers.get('x-requested-with') === 'fetch';
  const { id } = await params;
  const recurringExpenseId = Number(id);
  const formData = await request.formData();
  const raw = Object.fromEntries(formData.entries());
  const action = String(raw._action || 'update');

  if (!Number.isInteger(recurringExpenseId) || recurringExpenseId <= 0) {
    return NextResponse.json({ error: 'ID spesa ricorrente non valido' }, { status: 400 });
  }

  if (action === 'delete') {
    const deleted = await prisma.recurringExpense.deleteMany({ where: { id: recurringExpenseId, workspaceId: current.workspace.id, companyId: current.company.id } });
    if (deleted.count) await writeAuditLog({
      workspaceId: current.workspace.id, userId: current.user.id, action: 'DELETE',
      entityType: 'RecurringExpense', entityId: recurringExpenseId, request
    });
    return redirectToPath(appendFlash(redirectTarget(request, '/recurring-expenses'), { saved: 'deleted' }));
  }

  const existing = await prisma.recurringExpense.findFirst({ where: { id: recurringExpenseId, workspaceId: current.workspace.id, companyId: current.company.id } });
  if (!existing) return redirectToPath(appendFlash(redirectTarget(request, '/recurring-expenses'), { error: 'not_found' }));

  const parsed = RecurringExpenseSchema.safeParse(raw);
  if (!parsed.success) {
    return wantsJson
      ? NextResponse.json({error: parsed.error.issues[0]?.message || 'Controlla i dati della spesa ricorrente.', fields: parsed.error.flatten().fieldErrors}, {status: 400})
      : redirectToPath(appendFlash(redirectTarget(request, '/recurring-expenses'), {error: 'invalid'}));
  }
  const data = parsed.data;
  if (requiresNewScheduleStart({cadence: existing.cadence, day: existing.dueDay}, {cadence: data.cadence, day: data.dueDay}) && data.startDate < dateInputInTimeZone(current.company.timeZone)) {
    return NextResponse.json({error: 'Per cambiare la cadenza settimanale o il giorno della settimana, imposta una data iniziale da oggi in avanti. Le occorrenze già generate restano invariate.'}, {status: 400});
  }
  let supplierRef: {id: number; businessName: string} | null = null;
  try {
    if (data.expenseType === 'STANDARD') supplierRef = await resolveExistingSupplierReference(data, current.workspace.id);
  } catch (error) {
    if (error instanceof SupplierReferenceError) {
      return redirectToPath(appendFlash(redirectTarget(request, `/recurring-expenses/${recurringExpenseId}`), { error: error.code }));
    }
    throw error;
  }
  const categoryId = await resolveCategoryId(data.categoryId, current.workspace.id);
  const taxAuthority = data.expenseType === 'TAX_CONTRIBUTION' ? await prisma.taxAuthority.findFirst({where: {id: data.taxAuthorityId!, workspaceId: current.workspace.id}}) : null;
  const employee = data.expenseType === 'PAYROLL' ? await prisma.employee.findFirst({where: {id: data.employeeId!, workspaceId: current.workspace.id, companyId: current.company.id}}) : null;
  if (data.expenseType === 'TAX_CONTRIBUTION' && !taxAuthority) return NextResponse.json({error: 'Ente fiscale non valido'}, {status: 400});
  if (data.expenseType === 'PAYROLL' && !employee) return NextResponse.json({error: 'Dipendente non valido'}, {status: 400});
  const paymentMethod = await resolvePaymentMethod(data.paymentMethodId, current.workspace.id);
  if (data.isAutomaticPayment && data.bankId && !await prisma.bank.findFirst({where: {id: data.bankId, workspaceId: current.workspace.id}})) {
    return NextResponse.json({error: 'Banca non valida'}, {status: 400});
  }
  const isYearly = data.cadence === 'YEARLY' || data.cadence === 'EVERY_2_YEARS';

  await prisma.recurringExpense.update({
    where: { id: recurringExpenseId },
    data: {
      startDate: new Date(data.startDate),
      endDate: data.endDate ? new Date(data.endDate) : null,
      archivedAt: data.endDate && data.endDate < dateInputInTimeZone(current.company.timeZone) ? existing.archivedAt : null,
      cadence: data.cadence,
      dueDay: data.dueDay || null,
      dueMonth: isYearly ? (data.dueMonth || null) : null,
      generationTiming: data.generationTiming,
      expenseType: data.expenseType,
      isAutomaticPayment: data.isAutomaticPayment,
      billingPeriodMode: data.isDeclared ? data.billingPeriodMode : 'SAME_MONTH',
      billingMonth: data.isDeclared && data.billingPeriodMode === 'CUSTOM_MONTH' ? (data.billingMonth || null) : null,
      merchant: supplierRef?.businessName ?? taxAuthority?.name ?? (employee ? `${employee.lastName} ${employee.firstName}` : data.merchant),
      supplierId: supplierRef?.id ?? null,
      taxAuthorityId: taxAuthority?.id ?? null,
      employeeId: employee?.id ?? null,
      categoryId,
      description: data.description,
      amount: data.expenseType === 'PAYROLL' ? (data.payrollNetAmount ?? data.amount) + (data.payrollExtraCompensation ?? 0) : data.amount,
      payrollNetAmount: data.expenseType === 'PAYROLL' ? (data.payrollNetAmount ?? data.amount) : null,
      payrollExtraCompensation: data.expenseType === 'PAYROLL' ? (data.payrollExtraCompensation ?? 0) : null,
      payrollGrossAmount: data.expenseType === 'PAYROLL' ? data.payrollGrossAmount : null,
      payrollEmployerCost: data.expenseType === 'PAYROLL' ? data.payrollEmployerCost : null,
      payrollPeriodMode: data.expenseType === 'PAYROLL' ? (data.payrollPeriodMode ?? 'FULL_MONTH') : null,
      payrollPeriodMonthOffset: data.expenseType === 'PAYROLL' ? (data.payrollPeriodMonthOffset ?? -1) : null,
      payrollPeriodStartDay: data.expenseType === 'PAYROLL' && data.payrollPeriodMode === 'DAY_RANGE' ? data.payrollPeriodStartDay : null,
      payrollPeriodEndDay: data.expenseType === 'PAYROLL' && data.payrollPeriodMode === 'DAY_RANGE' ? data.payrollPeriodEndDay : null,
      vatRate: data.expenseType === 'STANDARD' ? data.vatRate : 0,
      isDeclared: data.expenseType === 'STANDARD' ? data.isDeclared : false,
      affectsFiscalProfit: data.expenseType === 'STANDARD' ? false : data.affectsFiscalProfit,
      hasElectronicInvoice: data.expenseType === 'STANDARD' && data.isDeclared ? data.hasElectronicInvoice : false,
      paymentMethodId: data.isAutomaticPayment ? (paymentMethod?.id ?? null) : null,
      bankId: data.isAutomaticPayment ? (data.bankId || null) : null,
      notes: data.notes || null
    }
  });
  await writeAuditLog({
    workspaceId: current.workspace.id, userId: current.user.id, action: 'UPDATE',
    entityType: 'RecurringExpense', entityId: recurringExpenseId,
    metadata: { amount: data.amount, cadence: data.cadence }, request
  });

  const target = redirectTarget(request, `/recurring-expenses/${recurringExpenseId}`);
  return redirectToPath(appendFlash(target, { saved: target.startsWith('/expenses/') ? 'recurrence_updated' : 'updated' }));
}
