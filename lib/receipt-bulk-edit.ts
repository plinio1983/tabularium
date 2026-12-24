import {createHash} from 'node:crypto';
import {existingReceiptLines, receiptLineSummary} from './cash-register-lines';
import {z} from 'zod';
import type {Prisma} from '@/generated/prisma/client';
import {preferredCashRegisterBankId} from './cash-register-bank';
import {zonedCalendarParts} from './company-time';
import {orderBanks, orderPaymentMethods} from './workspace-defaults';

const id = z.number().int().positive().max(2147483647);
export const receiptBulkInput = z.object({
  ids: z.array(id).transform(values => [...new Set(values)]).refine(values => values.length >= 2),
  change: z.discriminatedUnion('kind', [
    z.object({kind: z.literal('tax'), mode: z.enum(['vat', 'fiscal', 'nonFiscal']),
      vatRate: z.union([z.literal(0), z.literal(4), z.literal(10), z.literal(22)]).optional(),
      version: z.string().regex(/^[a-f0-9]{64}$/).optional()}).strict(),
    z.object({kind: z.literal('date'), date: z.string().date().regex(/^[1-9]/)}).strict(),
    z.object({kind: z.literal('description'), description: z.string().trim().min(1).max(200)}).strict(),
    z.object({kind: z.literal('channel'), salesChannelId: id, recalculate: z.boolean()}).strict(),
    z.object({kind: z.literal('payment'), paymentMethodId: id.optional(), bankId: id.optional()}).strict()
  ])
}).strict().refine(({change}) => {
  if (change.kind === 'tax') return (change.mode === 'nonFiscal') === (change.vatRate === undefined);
  return change.kind !== 'payment' || change.paymentMethodId || change.bankId;
});

export type ReceiptChange = z.infer<typeof receiptBulkInput>['change'];
export class ReceiptBulkError extends Error {}

export async function receiptOptions(db: Prisma.TransactionClient, workspaceId: number) {
  const identity = {id: true, name: true, icon: true} as const;
  const [methods, banks, channels] = await Promise.all([
    db.paymentMethod.findMany({where: {workspaceId, cashRegisterEnabled: true, kind: {in: ['INCOME', 'BOTH']}},
      select: {...identity, kind: true, isIncomeDefault: true, isFallback: true, systemRole: true}}),
    db.bank.findMany({where: {workspaceId}, select: {...identity, isFallback: true}}),
    db.incomeSalesChannel.findMany({where: {workspaceId}, orderBy: [{sortOrder: 'asc'}, {name: 'asc'}], select: identity})
  ]);
  return {methods: orderPaymentMethods(methods, 'INCOME'), banks: orderBanks(banks), channels};
}
export type ReceiptOptions = Awaited<ReturnType<typeof receiptOptions>>;

// Resolve the original wall clock on the new day, including changes in UTC offset.
export function moveReceiptDate(original: Date, date: string, zone: string) {
  const time = zonedCalendarParts(original, zone);
  if (!time) throw new ReceiptBulkError('Data dello scontrino non valida.');
  const midnight = Date.parse(date + 'T00:00:00Z');
  if (midnight === Date.UTC(time.year, time.month - 1, time.day)) return original;
  const desired = midnight + ((time.hour * 60 + time.minute) * 60 + time.second) * 1000 + original.getUTCMilliseconds();
  let instant = desired;
  for (let attempt = 0; attempt < 3; attempt++) {
    const candidate = new Date(instant);
    const local = zonedCalendarParts(candidate, zone);
    if (!local) break;
    const delta = desired - Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute, local.second, candidate.getUTCMilliseconds());
    if (!delta) return candidate;
    instant += delta;
  }
  throw new ReceiptBulkError("Il cambio dell’ora impedisce di mantenere uno degli orari. Scegli un’altra data.");
}

type Patch = {salesChannelId?: number; paymentMethodId?: number; creditBankId?: number; description?: string;
  creditDate?: Date; orderDate?: Date; billingMonth?: number; billingYear?: number};

export async function updateReceipts(tx: Prisma.TransactionClient, workspaceId: number, company: {id: number; timeZone: string},
                                     {ids, change}: z.infer<typeof receiptBulkInput>) {
  const scope = {workspaceId, companyId: company.id, incomeType: 'CASH_REGISTER'} as const;
  if (change.kind === 'tax') return editReceiptTax(tx, scope, ids, change);
  const checksPayment = change.kind === 'payment' || (change.kind === 'channel' && change.recalculate);
  const receipts = await tx.income.findMany({where: {...scope, id: {in: ids}}, select: {
    id: true, creditDate: true, paymentMethodId: true, salesChannelId: true, isFiscal: true,
    amount: checksPayment, receiptFiscalAmount: checksPayment,
    receiptLines: checksPayment && {where: {isFiscal: false}, take: 1, select: {id: true}}
  }});
  if (receipts.length !== ids.length) throw new ReceiptBulkError('Selezione non più valida. Aggiorna la lista degli scontrini.');

  const groups = new Map<string, {ids: number[]; data: Patch}>();
  function add(receiptId: number, data: Patch) {
    const key = JSON.stringify(data);
    const group = groups.get(key);
    if (group) group.ids.push(receiptId);
    else groups.set(key, {ids: [receiptId], data});
  }

  if (change.kind === 'description') {
    groups.set('description', {ids, data: {description: change.description}});
  } else if (change.kind === 'date') {
    const [billingYear, billingMonth] = change.date.split('-').map(Number);
    for (const receipt of receipts) {
      const creditDate = moveReceiptDate(receipt.creditDate, change.date, company.timeZone);
      add(receipt.id, {creditDate, orderDate: creditDate, billingYear, billingMonth});
    }
  } else {
    const channel = change.kind === 'channel' ? change.salesChannelId : undefined;
    const methodId = change.kind === 'payment' ? change.paymentMethodId : undefined;
    const bankId = change.kind === 'payment' ? change.bankId : undefined;
    if (channel && !await tx.incomeSalesChannel.findFirst({where: {workspaceId, id: channel}, select: {id: true}}))
      throw new ReceiptBulkError('Canale di vendita non disponibile.');
    if (change.kind === 'channel' && !change.recalculate) {
      groups.set('channel', {ids, data: {salesChannelId: channel}});
    } else {
      const [methods, banks, rules] = await Promise.all([
        tx.paymentMethod.findMany({where: {workspaceId, ...(methodId ? {id: methodId} : {id: {in: [...new Set(receipts.map(r => r.paymentMethodId))]}}),
          ...(!bankId || methodId ? {cashRegisterEnabled: true, kind: {in: ['INCOME', 'BOTH']}} : {})},
          select: {id: true, systemRole: true, cashRegisterDefaultBankId: true}}),
        tx.bank.findMany({where: {workspaceId}, select: {id: true, isFallback: true}}),
        bankId ? [] : tx.cashRegisterBankRule.findMany({where: {workspaceId}, select: {paymentMethodId: true, salesChannelId: true, bankId: true}})
      ]);
      const methodById = new Map(methods.map(m => [m.id, m]));
      const bankById = new Map(banks.map(b => [b.id, b]));
      const routing = new Map(rules.map(r => [r.paymentMethodId + ':' + r.salesChannelId, r.bankId]));
      let incompatible = 0;
      for (const receipt of receipts) {
        const method = methodById.get(methodId ?? receipt.paymentMethodId);
        if (!method) throw new ReceiptBulkError('Metodo non disponibile per il registratore di cassa.');
        const hasNonFiscal = !receipt.isFiscal || receipt.receiptLines.length > 0 ||
          (receipt.receiptFiscalAmount != null && Number(receipt.receiptFiscalAmount) < Number(receipt.amount));
        if (hasNonFiscal && method.systemRole !== 'CASH') {
          incompatible++;
          continue;
        }
        const rule = routing.get(method.id + ':' + (channel ?? receipt.salesChannelId));
        const account = bankId ?? preferredCashRegisterBankId(method.systemRole, rule, method.cashRegisterDefaultBankId);
        const bank = account && bankById.get(account);
        if (!bank) throw new ReceiptBulkError('Conto non disponibile. Verifica le regole di accredito per metodo e canale.');
        if (method.systemRole === 'CASH' && !bank.isFallback)
          throw new ReceiptBulkError('Per gli scontrini in contanti seleziona il conto Cassa.');
        add(receipt.id, {...(channel && {salesChannelId: channel}), ...(methodId && {paymentMethodId: methodId}), creditBankId: bank.id});
      }
      if (incompatible) throw new ReceiptBulkError('Scontrini con importi non fiscali: ' + incompatible + '. È consentito solo il pagamento in contanti.');
    }
  }

  for (const {ids: batch, data} of groups.values()) {
    const result = await tx.income.updateMany({where: {...scope, id: {in: batch}}, data});
    if (result.count !== batch.length) throw new ReceiptBulkError('Selezione cambiata. Aggiorna la lista e riprova.');
    const {creditDate, paymentMethodId, creditBankId} = data;
    if (creditDate || paymentMethodId || creditBankId) {
      await tx.incomeCredit.updateMany({where: {incomeId: {in: batch}},
        data: {...(creditDate && {creditDate}), ...(paymentMethodId && {paymentMethodId}), ...(creditBankId && {bankId: creditBankId})}});
    }
  }
  return {updated: ids.length};
}

export type ReceiptTaxChange = Extract<ReceiptChange, {kind: 'tax'}>;
export type ReceiptTaxPreview = {
  version: string;
  changed: number;
  lines: number;
  total: number;
  fiscalBefore: number;
  fiscalAfter: number;
  vatBefore: number;
  vatAfter: number;
};

async function editReceiptTax(tx: Prisma.TransactionClient,
                              scope: {workspaceId: number; companyId: number; incomeType: 'CASH_REGISTER'},
                              ids: number[], change: ReceiptTaxChange) {
  const receipts = await tx.income.findMany({
    where: {...scope, id: {in: ids}}, orderBy: {id: 'asc'},
    select: {
      id: true, updatedAt: true, amount: true, isFiscal: true, vatRate: true, receiptFiscalAmount: true, receiptVatAmount: true,
      paymentMethodRef: {select: {systemRole: true}},
      credits: {select: {paymentMethod: {select: {systemRole: true}}}, orderBy: {id: 'asc'}},
      receiptLines: {orderBy: {position: 'asc'}, select: {id: true, amount: true, isFiscal: true, vatRate: true}}
    }
  });
  if (receipts.length !== ids.length) throw new ReceiptBulkError('Selezione non più valida. Aggiorna la lista degli scontrini.');
  const {mode, vatRate} = change;
  // Bind confirmation to the exact rows and choices shown in the preview.
  const version = createHash('sha256').update(JSON.stringify([scope, mode, vatRate, receipts])).digest('hex');
  if (change.version && version !== change.version) throw new ReceiptBulkError('Gli scontrini sono cambiati. Controlla di nuovo il riepilogo.');

  let total = 0, fiscalBefore = 0, fiscalAfter = 0, vatBefore = 0, vatAfter = 0, lines = 0, incompatible = 0;
  const cents = (amount: number) => Math.round(amount * 100);
  const updates = [];
  for (const receipt of receipts) {
    const original = existingReceiptLines(receipt);
    const next = original.map(line => {
      if (mode === 'vat' && !line.isFiscal) return line;
      return {...line, isFiscal: mode !== 'nonFiscal', vatRate: vatRate ?? 0};
    });
    let before, after;
    try {
      before = receiptLineSummary(original);
      after = receiptLineSummary(next);
    } catch {
      throw new ReceiptBulkError('Controlla gli importi e le aliquote dello scontrino #' + receipt.id + '.');
    }
    if (before.amount !== Number(receipt.amount) ||
        (receipt.receiptFiscalAmount != null && Number(receipt.receiptFiscalAmount) !== before.receiptFiscalAmount)) {
      throw new ReceiptBulkError('Le voci dello scontrino #' + receipt.id + ' non corrispondono ai totali. Verifica lo scontrino singolarmente.');
    }
    if (after.hasNonFiscal && (receipt.paymentMethodRef.systemRole !== 'CASH' ||
        receipt.credits.some(credit => credit.paymentMethod.systemRole !== 'CASH'))) incompatible++;

    const changed = next.filter((line, i) => line.isFiscal !== original[i].isFiscal || line.vatRate !== original[i].vatRate);
    const previousVat = Number(receipt.receiptVatAmount ?? before.receiptVatAmount);
    total += cents(before.amount);
    fiscalBefore += cents(before.receiptFiscalAmount);
    fiscalAfter += cents(after.receiptFiscalAmount);
    vatBefore += cents(previousVat);
    vatAfter += cents(changed.length ? after.receiptVatAmount : previousVat);
    if (!changed.length) continue;
    lines += changed.length;
    const {isFiscal, vatRate: rate, receiptFiscalAmount, receiptVatAmount} = after;
    updates.push({id: receipt.id, data: {isFiscal, vatRate: rate, receiptFiscalAmount, receiptVatAmount,
      ...(mode !== 'vat' && {invoiceStatus: isFiscal ? 'EMESSA' : null})}});
  }
  if (incompatible) throw new ReceiptBulkError('Scontrini con pagamento diverso dai contanti: ' + incompatible + '. Le voci non fiscali richiedono il pagamento in contanti.');
  if (!updates.length) throw new ReceiptBulkError('Nessuna voce da modificare con queste impostazioni.');
  if (!change.version) {
    const preview: ReceiptTaxPreview = {version, changed: updates.length, lines, total: total / 100,
      fiscalBefore: fiscalBefore / 100, fiscalAfter: fiscalAfter / 100, vatBefore: vatBefore / 100, vatAfter: vatAfter / 100};
    return {preview};
  }

  // Historical receipts without item rows keep their original representation.
  await tx.incomeReceiptLine.updateMany({
    where: {incomeId: {in: updates.map(item => item.id)}, ...(mode === 'vat' && {isFiscal: true})},
    data: {isFiscal: mode !== 'nonFiscal', vatRate: vatRate ?? 0}
  });
  for (const {id, data} of updates) {
    await tx.income.update({where: {...scope, id}, data});
  }
  return {updated: updates.length};
}
