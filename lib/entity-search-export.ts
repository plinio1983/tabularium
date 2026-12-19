import {exportSet} from './export-data';
import {prisma} from './prisma';
import {employeeSearchWhere, matchesPartySearch} from './entity-list-search';
import {clientsCsv, employeesCsv, suppliersCsv} from './entity-csv-export';

export async function entitySearchExportCsv(entity: 'suppliers' | 'clients' | 'employees', workspaceId: number, companyId: number, params: URLSearchParams) {
  const filters = Object.fromEntries([...params.keys()].map(key => [key, params.getAll(key)]));
  if (entity === 'employees') {
    const records = await prisma.employee.findMany({where: employeeSearchWhere(filters, workspaceId, companyId), orderBy: [{lastName: 'asc'}, {firstName: 'asc'}]});
    return exportSet('employees', records, employeesCsv);
  }
  const businessName = params.get('businessName')?.trim();
  const where = {workspaceId, ...(businessName ? {businessName: {contains: businessName, mode: 'insensitive' as const}} : {})};
  if (entity === 'suppliers') {
    const records = (await prisma.supplier.findMany({where, include: {defaultExpenseCategory: true}, orderBy: {businessName: 'asc'}}))
      .filter(record => matchesPartySearch(record, filters, entity));
    return exportSet('suppliers', records, suppliersCsv);
  }
  const records = (await prisma.customer.findMany({where, include: {defaultSalesChannel: true}, orderBy: {businessName: 'asc'}}))
    .filter(record => matchesPartySearch(record, filters, entity));
  return exportSet('clients', records, clientsCsv);
}
