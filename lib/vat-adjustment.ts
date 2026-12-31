export type VatPeriod = {year: number; month: number};
export type VatDelta = {year: number; quarter: number; adjustmentAmount: number};
export type VatRevision = {
  date: string; author: string; action: string; reference: number; calculated: number; settled?: number;
  notes: string; attachmentName: string | null;
};
export type VatEntry = {
  id: number; version: number; cancelled: boolean; calculated: number; reference: number;
  notes: string; attachmentName: string | null; history: VatRevision[];
};
export type VatQuarter = {
  year: number; quarter: number; companyId: number; calculated: number; settled: number;
  entry: VatEntry | null; editable: boolean;
};

export function vatCents(value: number) {
  return Math.sign(value) * Math.round(Math.abs(value) * 100 + 1e-8);
}

export function parseVatReference(input: string, decimal = ',') {
  const clean = decimal === '.'
    ? input.trim().replace(/^(\d{1,3}(?:,\d{3})+)(?=\.|$)/, match => match.replaceAll(',', ''))
    : input.trim().replace(/^(\d{1,3}(?:\.\d{3})+)(?=,|$)/, match => match.replaceAll('.', ''));
  if (!/^\d{1,12}([,.]\d{1,2})?$/.test(clean)) return null;
  return vatCents(Number(clean.replace(',', '.')));
}

// All amounts are cents. Store the pre-payment reference so later payments
// reduce the balance without changing the saved adjustment.
export function reconcileVat(calculated: number, settled: number, target: number) {
  const adjustment = target - (calculated - settled);
  return {adjustment, reference: calculated + adjustment};
}

export function periodAdjustment(periods: VatPeriod[], deltas: VatDelta[]) {
  return deltas.reduce((sum, item) => periods.some(p => p.year === item.year && p.month === item.quarter * 3)
    ? sum + vatCents(item.adjustmentAmount) : sum, 0) / 100;
}

export function vatBalance(generated: number, deductible: number, settled: number, adjustment: number) {
  return (vatCents(generated - deductible) + vatCents(adjustment) - vatCents(settled)) / 100;
}

export function vatDrift({entry, calculated}: VatQuarter) {
  return entry && !entry.cancelled ? calculated - entry.calculated : 0;
}

export function vatQuarterSummary(quarter: VatQuarter) {
  const {entry, calculated, settled} = quarter;
  const active = entry !== null && !entry.cancelled;
  const drift = vatDrift(quarter);
  const residual = calculated - settled;
  const adjustment = active ? entry.reference - entry.calculated : 0;
  return {active, drift, residual, adjustment, balance: residual + adjustment};
}
