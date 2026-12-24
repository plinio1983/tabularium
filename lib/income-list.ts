import {zonedCalendarParts} from './company-time';
import {incomeFiscalAmount} from './cash-register-lines';
export type IncomeCashRegisterGroup = {
  key: string;
  billingYear: number;
  billingMonth: number;
  paymentMethodId: number;
  paymentMethod: string;
  paymentMethodIcon?: string | null;
  salesChannelId: number;
  salesChannel: string;
  salesChannelIcon?: string | null;
  isFiscal: boolean;
  amount: number;
  count: number;
  latestCreditDate: Date | null;
  vatRates: number[];
  mixedFiscal?: boolean;
};

type IncomeListRecord = {
  incomeType: string;
  billingYear: number;
  billingMonth: number;
  paymentMethodId: number;
  paymentMethodRef: { name: string; icon?: string | null };
  salesChannelId: number;
  salesChannelRef: { name: string; icon?: string | null };
  isFiscal: boolean;
  amount: unknown;
  creditDate: Date | null;
  vatRate: unknown;
  receiptFiscalAmount?: unknown;
  receiptLines?: Array<{isFiscal: boolean; vatRate: unknown}>;
};

/** Individual receipt rows retain their own amount and date in both viewports. */
export function prepareReceiptGroups<T extends {id: number; groupKey: string; amount: number; creditDate: string}>(
  groups: IncomeCashRegisterGroup[], receipts: T[] | undefined, individual: boolean
): Array<{group: IncomeCashRegisterGroup; members: T[] | undefined}> {
  return groups.flatMap(group => {
    const members = receipts?.filter(receipt => receipt.groupKey === group.key);
    if (!individual || !members) return [{group, members}];
    return members.map(receipt => ({
      group: {...group, key: `${group.key}:receipt-${receipt.id}`, count: 1, amount: receipt.amount, latestCreditDate: new Date(receipt.creditDate)},
      members: [receipt]
    }));
  });
}

// Compatibility for the existing mobile list.
export const prepareMobileReceiptGroups = prepareReceiptGroups;

export function incomeCashRegisterGroupKey(income: Pick<IncomeListRecord, 'billingYear' | 'billingMonth' | 'paymentMethodId' | 'salesChannelId' | 'isFiscal' | 'amount' | 'receiptFiscalAmount'>) {
  return [income.billingYear, income.billingMonth, income.paymentMethodId, income.salesChannelId,
    income.isFiscal && incomeFiscalAmount(income) < Number(income.amount) ? 'mixed' : income.isFiscal ? '1' : '0'].join(':');
}

/**
 * Produces the canonical rows consumed by IncomesList.
 * Cash-register receipts share stable aggregate keys across list views.
 * Hosts may also expose the corresponding individual receipts.
 */
export function prepareIncomeList<T extends IncomeListRecord>(incomes: T[]) {
  const standardIncomes = incomes.filter(income => income.incomeType !== 'CASH_REGISTER');
  const cashRegisterGroups = Array.from(incomes
    .filter(income => income.incomeType === 'CASH_REGISTER')
    .reduce((groups, income) => {
      const key = incomeCashRegisterGroupKey(income);
      const current = groups.get(key) ?? {
        key,
        billingYear: income.billingYear,
        billingMonth: income.billingMonth,
        paymentMethodId: income.paymentMethodId,
        paymentMethod: income.paymentMethodRef.name,
        paymentMethodIcon: income.paymentMethodRef.icon,
        salesChannelId: income.salesChannelId,
        salesChannel: income.salesChannelRef.name,
        salesChannelIcon: income.salesChannelRef.icon,
        isFiscal: income.isFiscal,
        mixedFiscal: income.isFiscal && incomeFiscalAmount(income) < Number(income.amount),
        amount: 0,
        count: 0,
        latestCreditDate: income.creditDate,
        vatRates: [] as number[]
      };
      current.amount += Number(income.amount);
      current.count += 1;
      if (income.creditDate && (!current.latestCreditDate || income.creditDate > current.latestCreditDate)) {
        current.latestCreditDate = income.creditDate;
      }
      const rates = income.receiptLines?.length ? income.receiptLines.filter(line => line.isFiscal).map(line => Number(line.vatRate)) : [Number(income.vatRate)];
      for (const rate of rates) if (!current.vatRates.includes(rate)) current.vatRates.push(rate);
      groups.set(key, current);
      return groups;
    }, new Map<string, IncomeCashRegisterGroup>()).values())
    .sort((a, b) => b.billingYear - a.billingYear
      || b.billingMonth - a.billingMonth
      || a.paymentMethod.localeCompare(b.paymentMethod, 'it'));

  return {standardIncomes, cashRegisterGroups};
}

// Receipt timestamps are instants. List sorting and month headings use UTC calendar fields.
export function receiptListDate(value: Date | null, timeZone: string) {
  if (!value) return null;
  const local = zonedCalendarParts(value, timeZone);
  return local && new Date(Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute, local.second, value.getUTCMilliseconds()));
}
