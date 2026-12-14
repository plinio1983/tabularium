import {receiptLineSummary, type ReceiptLine} from './cash-register-lines';
import {currencyInputToNumber, formatCurrencyInput} from './currency-input';
import {dateInputInTimeZone, zonedMidnightUtc} from './company-time';

export type ReceiptEditData = {
  receipt: {id: number; creditDate: string; description: string | null; salesChannelId: number; incomeCategoryId: number; paymentMethodId: number; bankId: number; lines: ReceiptLine[]};
  methods: Array<{id: number; name: string; icon?: string | null; enabled: boolean; systemRole?: string | null; defaultBankId: number | null; bankRules: Array<{salesChannelId: number; bankId: number}>}>;
  banks: Array<{id: number; name: string; icon?: string | null}>;
  channels: Array<{id: number; name: string; icon?: string | null}>;
};
export type ReceiptEditLine = {key: string; amount: string; isFiscal: boolean; vatRate: string; description: string};
export function receiptEditLines(lines: ReceiptLine[]): ReceiptEditLine[] {
  return lines.map((line, index) => ({key: `line-${index}`, amount: formatCurrencyInput(String(line.amount)), isFiscal: line.isFiscal,
    vatRate: String(line.isFiscal ? line.vatRate : 0), description: line.description ?? ''}));
}
export function receiptEditAmounts(lines: ReceiptEditLine[]): ReceiptLine[] {
  return lines.map(line => ({amount: currencyInputToNumber(line.amount), isFiscal: line.isFiscal, vatRate: line.isFiscal ? Number(line.vatRate) : 0, description: line.description.trim() || null}));
}
export function receiptEditPayload(data: ReceiptEditData, draft: {lines: ReceiptEditLine[]; date: string; description: string; channelId: string; methodId: string; bankId: string}, timeZone: string) {
  const lines = receiptEditAmounts(draft.lines);
  const summary = receiptLineSummary(lines);
  const method = data.methods.find(method => method.id === Number(draft.methodId) && method.enabled);
  if (!method) throw new Error('Seleziona un metodo di pagamento disponibile.');
  if (summary.hasNonFiscal && method.systemRole !== 'CASH') throw new Error('Gli importi non fiscali richiedono il pagamento in contanti.');
  if (!data.channels.some(channel => channel.id === Number(draft.channelId))) throw new Error('Seleziona il canale di vendita.');
  if (!data.banks.some(bank => bank.id === Number(draft.bankId))) throw new Error('Seleziona il conto di accredito.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date)) throw new Error('Inserisci una data valida.');
  const changedDate = new Date(zonedMidnightUtc(draft.date, timeZone).getTime() + 12 * 60 * 60 * 1000);
  if (dateInputInTimeZone(timeZone, changedDate) !== draft.date) throw new Error('Inserisci una data valida.');
  if (draft.description.trim().length > 200) throw new Error('La descrizione può contenere al massimo 200 caratteri.');
  return {lines, creditDate: draft.date === dateInputInTimeZone(timeZone, new Date(data.receipt.creditDate)) ? data.receipt.creditDate : changedDate.toISOString(),
    salesChannelId: Number(draft.channelId), incomeCategoryId: data.receipt.incomeCategoryId, description: draft.description.trim(), paymentMethodId: method.id, bankId: Number(draft.bankId)};
}
