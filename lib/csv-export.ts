import type {Language} from '../i18n/config';
import {exportText} from '../i18n/exports';
type CsvValue = string | number | boolean | Date | null | undefined | { toString(): string };

function csvText(value: CsvValue) {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'boolean') return value ? 'Sì' : 'No';
  return String(value);
}

function safeSpreadsheetCell(value: CsvValue) {
  const text = csvText(value);
  return /^[=+\-@]/.test(text) ? `'${text}` : text;
}

function escapeCsv(value: CsvValue) {
  const text = safeSpreadsheetCell(value).replaceAll('"', '""');
  return `"${text}"`;
}

export function createCsv(headers: string[], rows: CsvValue[][], language: Language = 'it') {
  const t = exportText(language);
  const cell = (value: CsvValue) => escapeCsv(typeof value === 'boolean' ? t(csvText(value)) : value);
  const lines = [
    headers.map(t).map(escapeCsv).join(';'),
    ...rows.map(row => row.map(cell).join(';'))
  ];
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function csvDecimal(language: Language) {
  return (value: {toString(): string} | null | undefined) =>
    value?.toString().replace('.', language === 'it' ? ',' : '.') ?? '';
}

export function csvDownload(csv: string, filename: string) {
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'private, no-store'
    }
  });
}
