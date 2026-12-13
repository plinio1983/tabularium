import {dateInputInTimeZone} from './company-time';

type Receipt = {incomeType: string; amount: unknown; creditDate: Date};

export function summarizeIncomeReceipts(records: Receipt[], timeZone: string) {
  const receipts = records.filter(record => record.incomeType === 'CASH_REGISTER');
  const days = new Map<string, number>();
  let totalCents = 0;
  for (const receipt of receipts) {
    const cents = Math.round(Number(receipt.amount) * 100);
    totalCents += cents;
    const day = dateInputInTimeZone(timeZone, receipt.creditDate);
    days.set(day, (days.get(day) ?? 0) + cents);
  }
  // In a tie, show the earliest day independently of list sorting.
  const best = [...days].sort(([dayA, amountA], [dayB, amountB]) => amountB - amountA || dayA.localeCompare(dayB))[0];
  return {count: receipts.length, average: receipts.length ? totalCents / 100 / receipts.length : 0, bestDay: best?.[0] ?? null};
}
