export const defaultQuickPeriod = 'last_90_days';
export const periodOptions = [
  ['all', 'Tutti i periodi'],
  ['last_30_days', 'Ultimi 30 giorni'], ['last_90_days', 'Ultimi 90 giorni'], ['year_to_date', 'Anno intero'],
  ...['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'].map((label, index) => [`month_${String(index + 1).padStart(2, '0')}`, label]),
  ['quarter_1', 'T.1 [ Gen - Mar ]'], ['quarter_2', 'T.2 [ Apr - Giu ]'], ['quarter_3', 'T.3 [ Lug - Set ]'], ['quarter_4', 'T.4 [ Ott - Dic ]'],
  ['custom', 'Data personalizzata'],
];
export const quickPeriodButtons = ['last_30_days', 'last_90_days', 'current_quarter', 'previous_quarter', 'year_to_date'] as const;
export function isRollingPeriod(value: string) { return ['last_30_days', 'last_90_days', 'this_month', 'last_3_months'].includes(value); }
export function accountingMonthRange(value: string, now: Date) {
  if (value !== 'this_month' && value !== 'last_3_months') return null;
  const start = new Date(now.getFullYear(), now.getMonth() - (value === 'last_3_months' ? 2 : 0), 1);
  const format = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  return {from: format(start), to: format(now)};
}
export function quickPeriodTarget(value: string, now: Date) {
  const year = now.getFullYear();
  const quarter = Math.floor(now.getMonth() / 3) + 1;
  if (value === 'current_quarter') return {value: `quarter_${quarter}`, year: String(year)};
  if (value === 'previous_quarter') return {value: `quarter_${quarter > 1 ? quarter - 1 : 4}`, year: String(quarter > 1 ? year : year - 1)};
  return {value, year: String(year)};
}
export function quickPeriodLabel(value: string, now: Date) {
  const quarter = Math.floor(now.getMonth() / 3) + 1;
  if (value === 'last_30_days') return '30 gg';
  if (value === 'last_90_days') return '90 gg';
  if (value === 'current_quarter') return `Tri ${quarter}`;
  if (value === 'previous_quarter') return `Tri ${quarter > 1 ? quarter - 1 : 4}`;
  return 'Anno';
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
