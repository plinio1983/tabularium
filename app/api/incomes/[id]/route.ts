import {summarizeProforma} from '@/lib/proforma';
import {checkReceivingMethods} from '@/lib/load-receiving-methods';
import {parseIncomeInput} from '@/lib/income-input';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getWorkspaceApiAccess, workspaceOperationalRoles } from '@/lib/auth';
import { appendFlash } from '@/lib/flash';
import { pathFromUrl, redirectToPath } from '@/lib/redirect';
import { ensureWorkspaceDefaults } from '@/lib/workspace-defaults';
import { writeAuditLog } from '@/lib/audit';
import { parseIncomeCredits, validateIncomeCredits } from '@/lib/income-credits';
import {resolveDefaultIncomeCategory} from '@/lib/income-category';
import {AttachmentValidationError, deleteExpenseAttachmentFile, normalizeExpenseAttachmentType, saveExpenseAttachmentFiles} from '@/lib/attachments';

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await getWorkspaceApiAccess(workspaceOperationalRoles);
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
  const current = access.current;
  await ensureWorkspaceDefaults(current.workspace.id);
  const { id } = await params;
  const incomeId = Number(id);
  const formData = await request.formData();
  const raw = Object.fromEntries(formData.entries());
  const action = String(raw._action || 'update');
  const rawReturnTo = new URL(request.url).searchParams.get('returnTo');
  const returnTo = pathFromUrl(rawReturnTo, `/incomes/${incomeId}`);

  if (action === 'delete') {
    const storedAttachments = await prisma.incomeAttachment.findMany({where: {incomeId, income: {workspaceId: current.workspace.id, companyId: current.company.id}}, select: {path: true}});
    const deleted = await prisma.income.deleteMany({ where: { id: incomeId, workspaceId: current.workspace.id, companyId: current.company.id } });
    if (deleted.count) await Promise.allSettled(storedAttachments.map(attachment => deleteExpenseAttachmentFile(attachment.path)));
    if (deleted.count) await writeAuditLog({
      workspaceId: current.workspace.id, userId: current.user.id, action: 'DELETE',
      entityType: 'Income', entityId: incomeId, request
    });
    return redirectToPath(appendFlash(pathFromUrl(rawReturnTo, '/incomes'), { saved: 'deleted' }));
  }

  const input = parseIncomeInput(raw);
  if ('error' in input) return NextResponse.json({error: input.error}, {status:400});
  const {parsed, proforma} = input;
  let credits = parseIncomeCredits(formData, null);
  if (!credits.length && parsed.isCredited && parsed.paymentMethodId && parsed.creditBankId && parsed.creditDate) {
    credits = [{creditDate: parsed.creditDate, paymentMethodId: parsed.paymentMethodId, bankId: parsed.creditBankId, amount: parsed.amount}];
  }
  let creditState;
  try {
    creditState = validateIncomeCredits(credits, parsed.amount);
  } catch (error) {
    return redirectToPath(appendFlash(returnTo || `/incomes/${incomeId}`, { error: 'invalid' }));
  }
  const [methods, banks, salesChannel, incomeCategory, customer] = await Promise.all([
    prisma.paymentMethod.findMany({ where: { workspaceId: current.workspace.id } }),
    prisma.bank.findMany({ where: { workspaceId: current.workspace.id } }),
    prisma.incomeSalesChannel.findFirst({ where: { id: parsed.salesChannelId, workspaceId: current.workspace.id } }),
    resolveDefaultIncomeCategory(current.workspace.id),
    prisma.customer.findFirst({ where: { id: parsed.customerId, workspaceId: current.workspace.id } })
  ]);
  const fallbackMethod = methods.find(method => method.isIncomeDefault) ?? methods[0];
  const fallbackBank = banks.find(bank => bank.id === current.company.primaryBankId) ?? banks[0];
  const invalidCredit = credits.some(credit => !methods.some(method => method.id === credit.paymentMethodId) || !banks.some(bank => bank.id === credit.bankId));
  if (!fallbackMethod || !fallbackBank || invalidCredit || !salesChannel || !incomeCategory || !customer) return NextResponse.json({ error: 'Configurazione incasso non valida' }, { status: 400 });
  const existing = await prisma.income.findFirst({ where: { id: incomeId, workspaceId: current.workspace.id, companyId: current.company.id }, include: {attachments: true} });
  if (!existing) {
    return redirectToPath(appendFlash(returnTo || '/incomes', { error: 'not_found' }));
  }
  if (existing.incomeType === 'CASH_REGISTER') return redirectToPath(`/incomes/cash-register?editId=${incomeId}&returnTo=${encodeURIComponent(returnTo || '/incomes')}`);
  if (Boolean(existing.proformaNumber) !== Boolean(proforma)) {
    return NextResponse.json({error: 'La modalità di un incasso salvato non può cambiare.'}, {status:409});
  }
  if (proforma) {
    const previous = summarizeProforma(existing.proforma)?.data.payments;
    if (proforma.data.payments === undefined && previous) proforma.data.payments = previous;
    if (!await checkReceivingMethods(current.company.id,current.workspace.id,proforma.data.payments ?? [],previous)) {
      return NextResponse.json({error:'Le coordinate di pagamento sono cambiate. Verifica le modalità selezionate.'},{status:409});
    }
  }
  const firstCredit = credits[0];
  const latestCredit = [...credits].sort((a, b) => b.creditDate.localeCompare(a.creditDate))[0];
  const legacyMethod = methods.find(method => method.id === (firstCredit?.paymentMethodId ?? parsed.paymentMethodId)) ?? fallbackMethod;
  const legacyBank = banks.find(bank => bank.id === (firstCredit?.bankId ?? parsed.creditBankId)) ?? fallbackBank;
  const legacyCreditDate = latestCredit?.creditDate ?? parsed.creditDate ?? parsed.dueDate;
  const [billingYear, billingMonth] = parsed.billingPeriod.split('-').map(Number);
  const existingAttachmentIds = formData.getAll('existingAttachmentIds').map(Number);
  const ownedAttachmentIds = new Set(existing.attachments.map(attachment => attachment.id));
  if (existingAttachmentIds.some(id => !Number.isInteger(id) || !ownedAttachmentIds.has(id))) {
    return redirectToPath(appendFlash(returnTo || `/incomes/${incomeId}`, {error: 'invalid_attachment'}));
  }
  const attachmentIdsToDelete = existing.attachments.filter(attachment => !existingAttachmentIds.includes(attachment.id)).map(attachment => attachment.id);
  const attachmentsToDelete = existing.attachments.filter(attachment => attachmentIdsToDelete.includes(attachment.id));
  let attachments;
  let attachmentUpdates: Array<{where: {id: number}; data: {type: ReturnType<typeof normalizeExpenseAttachmentType>}}> = [];
  try {
    attachmentUpdates = existingAttachmentIds.map((id, index) => ({where: {id}, data: {type: normalizeExpenseAttachmentType(formData.getAll('existingAttachmentTypes')[index])}}));
    attachments = await saveExpenseAttachmentFiles(formData.getAll('attachments'), existingAttachmentIds.length, formData.getAll('attachmentTypes'));
  } catch (error) {
    if (error instanceof AttachmentValidationError) return redirectToPath(appendFlash(returnTo || `/incomes/${incomeId}`, {error: 'invalid_attachment'}));
    throw error;
  }
  await prisma.income.update({
    where: { id: incomeId },
    data: {
      customerId: customer.id,
      salesChannelId: salesChannel.id,
      incomeCategoryId: incomeCategory.id,
      description: proforma && !formData.has('description') ? undefined : parsed.description || null,
      amount: parsed.amount,
      proforma: proforma?.data,
      proformaVat: proforma ? proforma.vat / 100 : null,
      paymentMethodId: legacyMethod.id,
      creditBankId: legacyBank.id,
      orderDate: new Date(parsed.orderDate),
      creditDate: new Date(legacyCreditDate),
      dueDate: new Date(parsed.dueDate),
      isCredited: creditState.isCredited,
      billingYear,
      billingMonth,
      isFiscal: parsed.isFiscal,
      invoiceStatus: parsed.isFiscal ? (parsed.invoiceStatus || 'NON_INVIATA') : null,
      vatRate: parsed.isFiscal ? parsed.vatRate : 0,
      notes: parsed.notes || null,
      credits: {
        deleteMany: {},
        create: credits.map(credit => ({
          creditDate: new Date(credit.creditDate),
          paymentMethodId: credit.paymentMethodId,
          bankId: credit.bankId,
          amount: credit.amount,
        })),
      },
      attachments: attachments.length || attachmentUpdates.length || attachmentIdsToDelete.length ? {
        create: attachments,
        update: attachmentUpdates,
        deleteMany: attachmentIdsToDelete.length ? {id: {in: attachmentIdsToDelete}} : undefined
      } : undefined,
    }
  });
  await Promise.allSettled(attachmentsToDelete.map(attachment => deleteExpenseAttachmentFile(attachment.path)));
  await writeAuditLog({
    workspaceId: current.workspace.id,
    userId: current.user.id,
    action: 'UPDATE',
    entityType: 'Income',
    entityId: incomeId,
    metadata: { amount: parsed.amount, isFiscal: parsed.isFiscal },
    request
  });

  return redirectToPath(appendFlash(returnTo || `/incomes/${incomeId}`, { saved: 'updated' }));
}
