import {resolveLanguage, type Language} from '@/i18n/config';
import {exportText, receiptExportError, selectionLimit} from '@/i18n/exports';
import {receiptSearchWhere} from '@/lib/receipt-search';
import {searchExportCsv} from '@/lib/search-export';
import {entitySearchExportCsv} from '@/lib/entity-search-export';
import {clientsCsv, employeesCsv, suppliersCsv} from '@/lib/entity-csv-export';
import {expensesCsv, incomesCsv, expensesCsvInclude, incomesCsvInclude} from '@/lib/record-csv-export';
import {ledgerFilters, type LedgerParams} from '@/lib/movement-ledger';
import {loadMovementLedgerExport} from '@/lib/movement-ledger-data';
import {ledgerExportLimit, movementLedgerCsv} from '@/lib/movement-ledger-export';
import {dateInputInTimeZone} from '@/lib/company-time';
import {filteredListHref} from '@/lib/live-search';
import {appendFlash} from '@/lib/flash';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getWorkspaceApiAccess, workspaceOperationalRoles } from '@/lib/auth';
import { csvDownload } from '@/lib/csv-export';
import {validatedReceiptCsv, receiptCsvLimit} from '@/lib/receipt-csv';
import {receiptInclude, receiptToCsvRow} from '@/lib/receipt-import';

import {exportSet, recurringExpenseInclude, recurringIncomeInclude, recurringExpensesCsv, recurringIncomesCsv, type ExportData} from '@/lib/export-data';
import {recurringExpenseWhere, recurringIncomeWhere} from '@/lib/recurring-search';
import {exportErrors, exportLabels} from '@/lib/export-labels';

type Entity = keyof typeof exportLabels;
type Scope = {workspaceId: number; companyId: number};
type Context = {params: Promise<{entity: string}>};

async function loadData(entity: Entity, scope: Scope, timeZone: string, params: URLSearchParams, ids?: number[]): Promise<ExportData> {
  const {workspaceId, companyId} = scope;
  const query: LedgerParams = {};
  for (const key of params.keys()) query[key] = params.getAll(key);
  const selected = { ...scope, id: {in: ids} };
  if (entity === 'recurring-expenses') {
    const records = await prisma.recurringExpense.findMany({
      where: ids ? selected : recurringExpenseWhere(query, workspaceId, companyId),
      include: recurringExpenseInclude,
      orderBy: ids ? [{startDate: 'desc'}, {id: 'desc'}] : [{isActive: 'desc'}, {startDate: 'asc'}],
    });
    return exportSet(entity, records, recurringExpensesCsv);
  }
  if (entity === 'recurring-incomes') {
    const records = await prisma.recurringIncome.findMany({
      where: ids ? selected : recurringIncomeWhere(query, workspaceId, companyId),
      include: recurringIncomeInclude, orderBy: [{isActive: 'desc'}, {startDate: 'asc'}],
    });
    return exportSet(entity, records, recurringIncomesCsv);
  }
  if (entity === 'payments' || entity === 'credits') {
    const from = params.get('exportFrom'), to = params.get('exportTo');
    const filters = ledgerFilters({...query, ...(from && to ? {dateFrom: from, dateTo: to} : {})}, dateInputInTimeZone(timeZone));
    const rows = await loadMovementLedgerExport(prisma, entity, workspaceId, companyId, timeZone, filters, ledgerExportLimit);
    const serialize = (records: typeof rows, language: Language) => movementLedgerCsv(entity, records, timeZone, language);
    return entity === 'payments' ? exportSet('payments', rows, serialize) : exportSet('credits', rows, serialize);
  }
  if (entity === 'receipts' && (ids || params.get('source') !== 'incomes')) {
    const records = await prisma.income.findMany({
      where: ids ? {...selected, incomeType: 'CASH_REGISTER'} : receiptSearchWhere(workspaceId, companyId, timeZone, query),
      include: receiptInclude, orderBy: [{creditDate: 'desc'}, {id: 'desc'}],
    });
    return exportSet(entity, records, (rows, language) => validatedReceiptCsv(rows, receiptToCsvRow, language));
  }
  if (!ids) {
    if (entity === 'suppliers' || entity === 'clients' || entity === 'employees') {
      return entitySearchExportCsv(entity, workspaceId, companyId, params);
    }
    return searchExportCsv(entity, workspaceId, companyId, timeZone, params);
  }
  const party = {workspaceId, id: {in: ids}};
  switch (entity) {
    case 'expenses': return exportSet(entity, await prisma.expense.findMany({
      where: selected, include: expensesCsvInclude, orderBy: [{receivedDate: 'desc'}, {id: 'desc'}],
    }), expensesCsv);
    case 'incomes': return exportSet(entity, await prisma.income.findMany({
      where: selected, include: incomesCsvInclude, orderBy: [{orderDate: 'desc'}, {id: 'desc'}],
    }), incomesCsv);
    case 'suppliers': return exportSet(entity, await prisma.supplier.findMany({
      where: party, include: {defaultExpenseCategory: true}, orderBy: {businessName: 'asc'},
    }), suppliersCsv);
    case 'clients': return exportSet(entity, await prisma.customer.findMany({
      where: party, include: {defaultSalesChannel: true}, orderBy: {businessName: 'asc'},
    }), clientsCsv);
    case 'employees': return exportSet(entity, await prisma.employee.findMany({
      where: selected, orderBy: [{lastName: 'asc'}, {firstName: 'asc'}],
    }), employeesCsv);
    default: throw new Error('Selezione non supportata');
  }
}

async function download(request: Request, {params}: Context) {
  const access = await getWorkspaceApiAccess(workspaceOperationalRoles);
  if (!access.ok) return NextResponse.json({error: access.error}, {status: access.status});
  const language = resolveLanguage(access.current.user?.language);
  const t = exportText(language);
  const {entity: key} = await params;
  const post = request.method === 'POST';
  if (!Object.hasOwn(exportLabels, key) || (post && ['payments', 'credits'].includes(key))) {
    return NextResponse.json({error: t('Esportazione non supportata')}, {status: 404});
  }
  const entity = key as Entity;
  const {workspace, company} = access.current;
  const search = new URL(request.url).searchParams;
  const form = post ? await request.formData() : null;
  const format = form?.get('format') ?? search.get('format') ?? 'csv';
  search.delete('format');
  if (format !== 'csv' && format !== 'pdf' && !(format === 'count' && !post)) {
    return NextResponse.json({error: t('Formato non supportato')}, {status: 400});
  }
  const orderedSearch = form?.get('scope') === 'search' && form.has('order') && !form.has('ids');
  const ids = form && !orderedSearch ? [...new Set(form.getAll('ids').map(Number).filter(id => Number.isSafeInteger(id) && id > 0))] : undefined;
  if (ids && !ids.length) return NextResponse.json({error: t('Seleziona almeno un record')}, {status: 400});
  const limit = entity === 'receipts' ? receiptCsvLimit : 5000;
  if (ids && ids.length > limit) return NextResponse.json({error: selectionLimit(limit, language)}, {status: 400});

  function fail(code: string) {
    if (post || format !== 'csv' || request.headers.get('accept') === 'application/json') {
      return NextResponse.json({error: t(exportErrors[code])}, {status: code === 'export_failed' ? 500 : 422});
    }
    const query: LedgerParams = {};
    for (const k of search.keys()) query[k] = search.getAll(k);
    delete query.exportFrom;
    delete query.exportTo;
    delete query.source;
    if (entity === 'receipts') query.incomeType = ['receipts'];
    const path = entity === 'payments' ? '/expenses/payments' : entity === 'credits' ? '/incomes/credits' : entity === 'receipts' ? '/incomes' : `/${entity}`;
    return NextResponse.redirect(new URL(appendFlash(filteredListHref(path, query), {error: code}), request.url), 303);
  }

  try {
    const data = await loadData(entity, {workspaceId: workspace.id, companyId: company.id}, company.timeZone, search, ids);
    if ((entity === 'payments' || entity === 'credits') && data.count > ledgerExportLimit) return fail('export_limit');
    if (ids && data.count !== ids.length) return NextResponse.json({error: t('Uno o più elementi selezionati non sono disponibili.')}, {status: 404});
    if (!data.count) return fail('export_empty');
    if (format === 'count') return NextResponse.json({count: data.count}, {headers: {'Cache-Control': 'private, no-store'}});
    // Client-side table sorting can only reorder the records already authorized by the query.
    const order = orderedSearch ? String(form.get('order')).split(',').map(Number) : ids;
    if (order?.length === data.count) {
      const positions = new Map(order.map((id, index) => [id, index]));
      if (data.records.every(row => positions.has(row.id))) {
        data.records.sort((a, b) => positions.get(a.id)! - positions.get(b.id)!);
      }
    }
    const today = dateInputInTimeZone(company.timeZone);
    const name = language === 'en' ? entity : entity === 'payments' ? 'pagamenti' : entity === 'credits' ? 'accrediti' : entity;
    if (format === 'pdf') {
      const {pdfDownload} = await import('@/lib/pdf-export');
      return await pdfDownload(data, {company: company.legalName || company.name, timeZone: company.timeZone, language, today, filters: ids ? null : search}, `${name}-${today}.pdf`);
    }
    return csvDownload(language === 'it' ? data.csv : data.csvFor(language), `${name}-${today}.csv`);
  } catch (error) {
    if (entity === 'receipts' && post && error instanceof Error && error.message.startsWith('Scontrino #')) {
      return NextResponse.json({error: receiptExportError(error.message, language)}, {status: 409});
    }
    return fail('export_failed');
  }
}

export const POST = download;
export const GET = download;
