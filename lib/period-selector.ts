import type {RecordTranslator} from '@/i18n/record-status';

export const defaultQuickPeriod = 'last_90_days';
const months = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'] as const;
const quarters = ['q1JanMar', 'q2AprJun', 'q3JulSep', 'q4OctDec'] as const;
export const periodOptions = [
  ['all', 'allPeriods'], ['last_30_days', 'last30Days'], ['last_90_days', 'last90Days'], ['year_to_date', 'fullYear'],
  ...months.map((key, index) => [`month_${String(index + 1).padStart(2, '0')}`, key] as const),
  ...quarters.map((key, index) => [`quarter_${index + 1}`, key] as const),
  ['custom', 'dateCustom'],
] as const;

export function recordPeriodOptions(tr: RecordTranslator, kind: 'expense' | 'income') {
  const quickDateOptions = periodOptions.filter(([value]) => value !== 'custom').map(([value, key]) => [value, tr(key)]);
  const quickBillingPeriodOptions = kind === 'income'
    ? quickDateOptions.filter(([value]) => value !== 'all')
    : [['this_month', tr('currentMonth')], ['last_3_months', tr('currentAndPreviousTwoMonths')],
      ...quickDateOptions.filter(([value]) => value !== 'all' && !value.startsWith('last_'))];
  return {quickDateOptions, quickBillingPeriodOptions};
}

export const quickPeriodButtons = ['last_30_days', 'last_90_days', 'current_quarter', 'previous_quarter', 'year_to_date'] as const;
export function isRollingPeriod(value: string) { return ['last_30_days', 'last_90_days', 'this_month', 'last_3_months'].includes(value); }
export function accountingMonthRange(value: string, now: Date) {
  if (value !== 'this_month' && value !== 'last_3_months') return null;
  const start = new Date(now.getFullYear(), now.getMonth() - (value === 'last_3_months' ? 2 : 0), 1);
  const format = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  return {from: format(start), to: format(now)};
}
export function quickPeriodTarget(value: string, now: Date, selectedYear?: string) {
  const year = now.getFullYear();
  const quarter = Math.floor(now.getMonth() / 3) + 1;
  if (value === 'current_quarter') return {value: `quarter_${quarter}`, year: selectedYear || String(year)};
  if (value === 'previous_quarter') return {value: `quarter_${quarter > 1 ? quarter - 1 : 4}`, year: selectedYear || String(quarter > 1 ? year : year - 1)};
  // Rolling ranges use today's date, but must keep the picker year for the annual shortcut.
  return {value, year: selectedYear || String(year)};
}
export function quickPeriodLabel(value: string, now: Date, tr: RecordTranslator) {
  if (value === 'last_30_days' || value === 'last_90_days') return tr('daysShort', {days: value === 'last_30_days' ? 30 : 90});
  if (value === 'current_quarter' || value === 'previous_quarter') {
    return tr('shortQuarter', {quarter: quickPeriodTarget(value, now).value.slice(-1)});
  }
  return tr('year');
}

// Use the same calendar year as the active search mode, before applying list filters.
export function quickPeriodYears<T>(records: readonly T[], currentYear: number, yearOf: (record: T) => number | null | undefined) {
  const years = new Set([String(currentYear), String(currentYear - 1)]);
  for (const record of records) {
    const year = yearOf(record);
    if (year && year <= currentYear) years.add(String(year));
  }
  return [...years];
}
