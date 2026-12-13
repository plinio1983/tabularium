import type {Prisma} from '@/generated/prisma/client';
import {employeeNameSearch} from './live-search';

type Filters = Record<string, string | string[] | undefined>;
const value = (filters: Filters, key: string) => {const item = filters[key]; return Array.isArray(item) ? item[0] ?? '' : item ?? '';};
type Party = {businessName: string; alias?: string | null; email?: string | null; vatNumber?: string | null; taxCodeSdi?: string | null; pec?: string | null; iban?: string | null; swift?: string | null};
export function matchesPartySearch(record: Party, filters: Filters, kind: 'suppliers' | 'clients') {
  const normalize = (item: unknown) => kind === 'suppliers' ? String(item ?? '').trim().toLowerCase() : String(item ?? '').trim().toLocaleLowerCase('it');
  const keys = ['businessName', 'alias', 'email', 'vatNumber', 'taxCodeSdi', 'pec', 'iban', ...(kind === 'clients' ? ['swift'] : [])] as Array<keyof Party>;
  return keys.every(key => !value(filters, key) || normalize(record[key]).includes(normalize(value(filters, key))));
}
const filterDate = (input: string, end = false) => /^\d{4}-\d{2}-\d{2}$/.test(input) ? new Date(`${input}T${end ? '23:59:59.999' : '00:00:00.000'}Z`) : undefined;
export function employeeSearchWhere(filters: Filters, workspaceId: number, companyId: number): Prisma.EmployeeWhereInput {
  const fields: Prisma.EmployeeWhereInput = {};
  for (const key of ['firstName', 'lastName', 'employeeCode', 'taxCode', 'email', 'phone', 'iban'] as const) {
    const text = value(filters, key).trim();
    if (text) fields[key] = {contains: text, mode: 'insensitive'};
  }
  const status = value(filters, 'status');
  const hiredFrom = filterDate(value(filters, 'hiredFrom')), hiredTo = filterDate(value(filters, 'hiredTo'), true);
  const terminatedFrom = filterDate(value(filters, 'terminatedFrom')), terminatedTo = filterDate(value(filters, 'terminatedTo'), true);
  const search = value(filters, 'search').trim();
  return {workspaceId, companyId, ...fields,
    ...(status === 'ACTIVE' || status === 'INACTIVE' ? {status} : {}),
    ...(hiredFrom || hiredTo ? {hiredAt: {...hiredFrom && {gte: hiredFrom}, ...hiredTo && {lte: hiredTo}}} : {}),
    ...(terminatedFrom || terminatedTo ? {terminatedAt: {...terminatedFrom && {gte: terminatedFrom}, ...terminatedTo && {lte: terminatedTo}}} : {}),
    ...(search ? {AND: employeeNameSearch(search)} : {})};
}
