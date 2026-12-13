import type {Prisma} from '@/generated/prisma/client';
import {createCsv} from './csv-export';

export function suppliersCsv(records: Prisma.SupplierGetPayload<{include: {defaultExpenseCategory: true}}>[]) {
  return createCsv(['ID', 'Ragione sociale', 'Alias', 'Email', 'P.IVA', 'Codice SDI/Fiscale', 'PEC', 'IBAN', 'Categoria predefinita', 'Aliquota IVA predefinita', 'Note interne'],
    records.map(record => [record.id, record.businessName, record.alias, record.email, record.vatNumber, record.taxCodeSdi,
      record.pec, record.iban, record.defaultExpenseCategory?.name,
      record.defaultVatRate == null ? null : `${record.defaultVatRate.toString()}%`, record.internalNotes]));
}
export function clientsCsv(records: Prisma.CustomerGetPayload<{include: {defaultSalesChannel: true}}>[]) {
  return createCsv(['ID', 'Ragione sociale', 'Alias', 'Email', 'P.IVA', 'Codice SDI/Fiscale', 'PEC', 'IBAN', 'SWIFT', 'Canale di vendita predefinito', 'Note interne'],
    records.map(record => [record.id, record.businessName, record.alias, record.email, record.vatNumber, record.taxCodeSdi,
      record.pec, record.iban, record.swift, record.defaultSalesChannel?.name, record.internalNotes]));
}
export function employeesCsv(records: Prisma.EmployeeGetPayload<{}>[]) {
  return createCsv(['ID', 'Nome', 'Cognome', 'Matricola', 'Codice fiscale', 'Email', 'Telefono', 'IBAN', 'Assunzione', 'Cessazione', 'Stato', 'Note interne'],
    records.map(record => [record.id, record.firstName, record.lastName, record.employeeCode, record.taxCode, record.email,
      record.phone, record.iban, record.hiredAt, record.terminatedAt, record.status === 'ACTIVE' ? 'Attivo' : 'Inattivo', record.internalNotes]));
}
