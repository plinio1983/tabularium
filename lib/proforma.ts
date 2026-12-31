import {receivingSchema} from './company-receiving-methods';
import {z} from 'zod';

export const units = ['pz', 'g', 'kg', 'ml', 'l', 'cc', 'cm', 'mt'];
export const rates = [0,4,10,22];
const decimal = z.string().trim().regex(/^\d{1,10}([.,]\d{1,4})?$/).transform(value => value.replace(',', '.'));
const lineSchema = z.object({
    description: z.string().trim().min(1).max(240),
    quantity: decimal, price: decimal,
    unit: z.string().trim().min(1).max(16).regex(/^[\p{L}\p{N} ./_-]+$/u),
    rate: z.number().refine(rate => rates.includes(rate))
});
const schema = z.object({
  included: z.boolean(),
  payments: z.array(receivingSchema).optional(),
  lines: z.array(lineSchema).min(1).max(200)
});
export type Proforma = z.infer<typeof schema>;
export type Line = Proforma['lines'][number];
export function newLine(): Line {
  return {description:'', quantity:'1', unit:'pz', price:'', rate:22};
}

export function stepQuantity(value: string, delta: -1 | 1): string | null {
  const parsed = decimal.safeParse(value.trim() || '0');
  if (!parsed.success) return null;
  const [whole, fraction] = parsed.data.split('.');
  const next = Number(whole) + delta;
  if (next < 0 || next > 9999999999 || (next === 0 && !Number(fraction))) return null;
  return fraction ? `${next},${fraction}` : String(next);
}

function scaled(value: string) {
  const [whole, fraction = ''] = value.split('.');
  return BigInt(whole + fraction.padEnd(4,'0'));
}
const round = (n: bigint, d: bigint) => (n + d / 2n) / d;
const maxCents = 999999999999n;

// Quantity and unit price each carry four decimals. Round each extended price once to cents.
export function lineTotals(input: Line, included: boolean) {
  const price = decimal.safeParse(input.price);
  const quantity = decimal.safeParse(input.quantity);
  if (!price.success || !quantity.success || !rates.includes(input.rate)) return null;
  const base = round(scaled(price.data) * scaled(quantity.data), 1000000n);
  const vat = round(base * BigInt(input.rate), BigInt(included ? 100 + input.rate : 100));
  const gross = included ? base : base + vat;
  if (!gross || gross > maxCents) return null;
  return {gross:Number(gross), vat:Number(vat), net:Number(gross - vat)};
}

export function fiscalDocument(value: Proforma, fiscal: boolean): Proforma {
  return fiscal ? value : {...value, lines:value.lines.map(line => ({...line, rate:0}))};
}

export function lineError(line: Line, included: boolean, tr?: import('@/i18n/record-status').RecordTranslator) {
  const result = lineSchema.safeParse(line);
  if (!result.success) {
    switch (result.error.issues[0].path[0]) {
      case 'description': return {field:'description', message:tr?.('lineDescription') ?? 'Inserisci una descrizione.'};
      case 'unit': return {field:'unit', message:tr?.('lineUnit') ?? 'Indica un’unità di misura valida.'};
      case 'quantity': return {field:'quantity', message:tr?.('lineQuantity') ?? 'Inserisci una quantità con massimo 4 decimali.'};
      default: return {field:'price', message:tr?.('linePrice') ?? 'Inserisci un prezzo con massimo 4 decimali.'};
    }
  }
  if (!Number(result.data.quantity)) return {field:'quantity', message:tr?.('positiveQuantity') ?? 'La quantità deve essere maggiore di zero.'};
  if (!lineTotals(line,included)) return {field:'price', message:tr?.('lineRange') ?? 'Controlla il prezzo. Il totale della voce deve essere compreso tra 0,01 € e 9.999.999.999,99 €.'};
  return null;
}

export function summarizeProforma(input: unknown) {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return null;
  const data = parsed.data;
  const byRate = new Map<number, number>();
  let gross = 0, vat = 0;
  const rows = [];
  for (const line of data.lines) {
    const totals = lineTotals(line, data.included);
    if (!totals) return null;
    gross += totals.gross;
    vat += totals.vat;
    if (gross > maxCents) return null;
    byRate.set(line.rate, (byRate.get(line.rate) ?? 0) + totals.vat);
    rows.push({...line, ...totals});
  }
  return {data, rows, gross, vat, net:gross-vat, byRate, rate:byRate.size === 1 ? rows[0].rate : 0};
}

export function parseProforma(value: unknown) {
  if (value == null) return null;
  const result = summarizeProforma(typeof value === 'string' ? JSON.parse(value) : value);
  if (!result) throw new Error('Voci proforma non valide');
  return result;
}

export function proformaRates(value: unknown) {
  return [...new Set((value as Proforma | null)?.lines?.map(line => line.rate))];
}
export const euroCents = (n: number, locale = 'it-IT') => (n/100).toLocaleString(locale,{style:'currency',currency:'EUR'});

// A new document must not silently reuse bank details from a historical snapshot.
export function copyProforma(input: unknown) {
  if (input == null) return undefined;
  return {...schema.parse(input),payments: []};
}
