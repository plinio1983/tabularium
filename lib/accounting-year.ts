import {lastCompletedMonthInTimeZone, yearMonthInTimeZone} from './company-time';

type Scope = {membership: {accountingYears: unknown}; company: {id: number; timeZone: string}};

export function validAccountingYear(value: unknown, currentYear: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 2000 && value <= currentYear;
}

export function accountingYear({membership, company}: Scope, now = new Date()) {
  const currentYear = yearMonthInTimeZone(company.timeZone, now).year;
  const years = membership.accountingYears;
  const saved = years && typeof years === 'object' ? (years as Record<string, unknown>)[company.id] : undefined;
  return validAccountingYear(saved, currentYear) ? saved : currentYear;
}

export function reportMonthForYear(year: number, today: {year: number; month: number}, month = 12, period: string | null = null) {
  if (period === 'year') return 1;
  const limit = year === today.year ? today.month : 12;
  const selected = Math.min(month, limit);
  return period === 'quarter' ? Math.floor((selected - 1) / 3) * 3 + 1 : selected;
}

// Explicit URLs are local overrides. Only rewrite stored filters or an explicit year change.
export function applyPickerYear(params: URLSearchParams, year: number) {
  if (params.has('accountingYear')) params.set('accountingYear', String(year));
  for (const prefix of ['date', 'billingPeriod']) {
    if (params.has(prefix + 'Quick') || params.has(prefix + 'Year')) params.set(prefix + 'Year', String(year));
  }
  return params;
}

export function yearDestination(path: string, search: string, year: number, today: {year: number; month: number}) {
  const params = new URLSearchParams(search);
  if (path === '/') return '/?annualYear=' + year;
  const report = /^\/months\/\d+\/(\d+)$/.exec(path);
  if (report) {
    const month = reportMonthForYear(year, today, Number(report[1]), params.get('period'));
    params.delete('compareMonth');
    params.delete('compare');
    return `/months/${year}/${month}` + (params.size ? `?${params}` : '');
  }
  if (/^\/(expenses(\/payments)?|incomes(\/credits)?)$/.test(path)) {
    applyPickerYear(params, year);
    params.delete('page');
    return path + (params.size ? '?' + params : '');
  }
}

export function reportHref(state: {year: number; today: {year: number; month: number}} | null, timeZone: string) {
  const reportPeriod = state ? {year: state.year, month: state.year < state.today.year ? 12 : Math.max(1, state.today.month - 1)}
    : lastCompletedMonthInTimeZone(timeZone);
  return `/months/${reportPeriod.year}/${reportPeriod.month}?mode=overall&returnTo=${encodeURIComponent('/')}`;
}
