import {defaultQuickPeriod} from './period-selector';

export function recordPeriodHref(search: string, value: string, year: string, accounting: boolean, kind: 'expenses' | 'incomes') {
  const params = new URLSearchParams(search);
  for (const key of ['page', 'new', 'saved', 'error', 'orderDateFrom', 'orderDateTo', 'dateQuick', 'dateYear', 'accountingYear', 'billingPeriodFrom', 'billingPeriodTo', 'billingPeriodQuick', 'billingPeriodYear', 'billingPeriod', 'creditDateFrom', 'creditDateTo', 'period']) params.delete(key);
  params.set(accounting ? 'billingPeriodQuick' : 'dateQuick', value || (accounting ? 'last_3_months' : defaultQuickPeriod));
  params.set(accounting ? 'billingPeriodYear' : 'dateYear', year);
  params.set('view', accounting ? 'fiscale' : 'andamento');
  return `/${kind}?${params}`;
}

export function expensePeriodHref(search: string, value: string, year: string, accounting: boolean) {
  return recordPeriodHref(search, value, year, accounting, 'expenses');
}

export function incomePeriodHref(search: string, value: string, year: string, accounting: boolean) {
  return recordPeriodHref(search, value, year, accounting, 'incomes');
}

export function expensePeriodForMode(value: string, accounting: boolean) {
  if (accounting) {
    if (value === 'last_30_days' || value === 'this_month') return 'this_month';
    if (value === 'last_90_days' || value === 'last_3_months' || value === 'custom' || !value) return 'last_3_months';
  } else {
    if (value === 'this_month') return 'last_30_days';
    if (value === 'last_3_months' || value === 'custom' || !value) return 'last_90_days';
  }
  return value;
}
