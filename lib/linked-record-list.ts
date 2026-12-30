import {detailBackHref} from './detail-navigation';

type Filters = Record<string, string | string[] | undefined>;
export const linkedListContextKeys = ['supplierId', 'employeeId', 'customerId', 'listReturnTo'] as const;
function first(value: string | string[] | undefined) {return Array.isArray(value) ? value[0] ?? '' : value ?? '';}

/** Invalid IDs fail closed rather than removing the entity filter. */
export function entityFilterId(value: string | string[] | undefined): number | null {
  const raw = first(value);
  if (!raw) return null;
  const id = Number(raw);
  return /^\d+$/.test(raw) && Number.isSafeInteger(id) && id > 0 ? id : 0;
}

export function linkedListReturnHref(raw: string | null | undefined, listPath: string) {
  if (listPath === '/incomes' && raw === '/incomes/cash-register') return raw;
  const href = detailBackHref(raw ?? undefined, listPath, '');
  if (!href) return '';
  const url = new URL(href, 'http://tabularium.local');
  const allowed = listPath === '/expenses/payments' || listPath === '/expenses' ? /^\/(suppliers|employees)\/[1-9]\d*\/?$/
    : listPath === '/incomes/credits' || listPath === '/incomes' ? /^\/clients\/[1-9]\d*\/?$/ : null;
  if (!allowed?.test(url.pathname)) return '';
  url.searchParams.delete('mobileList');
  url.searchParams.delete('new');
  return `${url.pathname}${url.search}`;
}

export function linkedRecordListHref(kind: 'supplier' | 'employee' | 'customer', id: number, detailHref: string) {
  const path = kind === 'customer' ? '/incomes' : '/expenses';
  const query = new URLSearchParams({mobileList: '1', dateQuick: 'all', view: 'andamento', [`${kind}Id`]: String(id)});
  const origin = linkedListReturnHref(detailHref, path);
  if (origin) query.set('listReturnTo', origin);
  return `${path}?${query}`;
}

export function summaryListHref(listHref: string, filter: {accountingYear: number} | {residual: 'open'} |
  {invoiceStatus: 'received' | 'not_received'} | {paymentStatus: 'with_payments'} | {creditStatus: 'not_complete'}) {
  const url = new URL(listHref, 'http://tabularium.local');
  for (const [key, value] of Object.entries(filter)) url.searchParams.set(key, String(value));
  return url.pathname + url.search;
}

export function linkedListContextEntries(filters: Filters): Array<[string, string]> {
  return linkedListContextKeys.flatMap(key => first(filters[key]) ? [[key, first(filters[key])] as [string, string]] : []);
}

export function cashRegisterReceiptsHref(listOpen = true) {
  const query = new URLSearchParams({incomeType: 'receipts', listReturnTo: '/incomes/cash-register'});
  if (listOpen) query.set('mobileList', '1');
  return `/incomes?${query}`;
}

export function resetRecordListHref(path: '/expenses' | '/incomes', filters: Filters, listOpen: boolean) {
  const origin = linkedListReturnHref(first(filters.listReturnTo), path);
  if (origin === '/incomes/cash-register') return cashRegisterReceiptsHref(listOpen);
  const query = new URLSearchParams(origin ? linkedListContextEntries(filters) : []);
  if (origin) {query.set('listReturnTo', origin); query.set('dateQuick', 'all'); query.set('view', 'andamento');}
  if (listOpen) query.set('mobileList', '1');
  return `${path}${query.size ? `?${query}` : ''}`;
}
