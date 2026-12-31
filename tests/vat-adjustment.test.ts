import assert from 'node:assert/strict';
import test from 'node:test';
import {allowedPage, allows} from '../lib/access-profile';
import {buildPeriodReport, fiscalQuarterMonths} from '../lib/reports';
import {parseVatReference, periodAdjustment, reconcileVat, vatBalance, vatCents, vatDrift, vatQuarterSummary, type VatQuarter} from '../lib/vat-adjustment';

const periods = fiscalQuarterMonths(2025, 3);
const adjustment = {year: 2025, quarter: 1, adjustmentAmount: -14.45};
const income = {id: 1, billingYear: 2025, billingMonth: 2, amount: 1220, isFiscal: true, vatRate: 22, credits: []};
const payment = {id: 1, year: 2025, month: 3, expenseType: 'VAT_SETTLEMENT', amount: 205.55, payments: [{amount: 205.55}]};

test('rettifica IVA in centesimi, importi F24 italiani e importi non validi', () => {
  assert.equal(parseVatReference('5.245,32'), 524532);
  assert.equal(parseVatReference('5245.32'), 524532);
  assert.equal(parseVatReference('0'), 0);
  assert.equal(parseVatReference('5,245.32', '.'), 524532);
  assert.equal(parseVatReference('3,000', '.'), 300000);
  assert.equal(parseVatReference('3.000', '.'), null);
  assert.equal(parseVatReference('3.00', '.'), 300);
  for (const bad of ['', '-10', '1,234', '3.2.1', 'Infinity', '1e3']) assert.equal(parseVatReference(bad), null);
  assert.equal(vatCents(-1.005), -101);
  assert.equal(vatBalance(8500, 3200, 5245.32, -54.68), 0);
  assert.equal(vatBalance(8500, 3200, 0, 65.80), 5365.8);
  assert.equal(vatBalance(0, 100, 0, -30), -130);
});

test('la rettifica compare una volta nel mese di chiusura, nel trimestre e nell’anno', () => {
  const deltas = [adjustment, {...adjustment, year: 2024}, {...adjustment, quarter: 2, adjustmentAmount: 5}];
  assert.equal(periodAdjustment(periods.slice(0, 2), deltas), 0);
  assert.equal(periodAdjustment(periods.slice(2), deltas), -14.45);
  assert.equal(periodAdjustment(periods, deltas), -14.45);
  assert.equal(periodAdjustment([...periods, ...fiscalQuarterMonths(2025, 6)], deltas), -9.45);
});

for (const mode of ['overall', 'fiscal'] as const) {
  test('F24 già registrato, saldi e utile invariati salvo residuo IVA · ' + mode, () => {
    const original = buildPeriodReport(periods, [income], [payment], mode);
    const report = buildPeriodReport(periods, [income], [payment], mode, 'Europe/Rome', undefined, [adjustment]);
    assert.equal(report.totals.remainingVat, 0);
    assert.deepEqual(report.monthlyBreakdown.map(m => m.totals.rettificaIva), [0, 0, -14.45]);
    assert.deepEqual(report.totals, {...original.totals, remainingVat: 0});
    assert.deepEqual(report.expenseMovements, original.expenseMovements);
    assert.deepEqual(report.incomeMovements, original.incomeMovements);
    const changed = buildPeriodReport(periods, [{...income, amount: 1342}], [payment], mode, 'Europe/Rome', undefined, [adjustment]);
    assert.equal(changed.totals.remainingVat, 22);
  });
}

test('riconciliazione a zero, pagamento successivo e annullamento', () => {
  const q: VatQuarter = {year: 2025, quarter: 1, companyId: 1, editable: true, calculated: 22000, settled: 0,
    entry: {id: 1, version: 1, calculated: 22000, reference: 22000, cancelled: false, notes: '', history: [], attachmentName: null}};
  assert.equal(vatDrift({...q, settled: 22000}), 0);
  assert.equal(vatDrift({...q, calculated: 21500}), -500);
  assert.equal(vatDrift({...q, calculated: 21500, entry: {...q.entry!, cancelled: true}}), 0);
});

test('la delega IVA non apre i report generali o le liste', () => {
  const member = {workspaceId: 1, accessProfileId: 5, accessProfile: {workspaceId: 1, permissions: ['vatAdjustments']}};
  assert.ok(allowedPage(member, '/months/iva'));
  assert.ok(!allowedPage(member, '/months'));
  assert.ok(!allows(member, 'expenses'));
  assert.ok(!allows({...member, workspaceId: 2}, 'vatAdjustments'));
});

for (const mode of ['overall', 'fiscal'] as const) {
  test('il saldo annuale somma i trimestri saldati senza residui di arrotondamento · ' + mode, () => {
    const year = Array.from({length: 12}, (_, i) => ({year: 2025, month: i + 1}));
    const sales = [3, 6].map(month => ({...income, id: month, billingMonth: month, amount: 100}));
    // 100 € lordi al 22% generano 18,032786… € di IVA per ciascun trimestre.
    for (const [first, second] of [[-0.03, -0.03], [-0.03, 0.03], [0, 0]]) {
      const deltas = [first, second].map((adjustmentAmount, i) => ({...adjustment, quarter: i + 1, adjustmentAmount}));
      const paid = deltas.map(({quarter, adjustmentAmount}) => {
        const amount = (1803 + vatCents(adjustmentAmount)) / 100;
        return {...payment, id: quarter, month: quarter * 3, amount, payments: [{amount}]};
      });
      const balance = (range: typeof year) => buildPeriodReport(range, sales, paid, mode, 'Europe/Rome', undefined, deltas).totals.remainingVat;
      assert.equal(balance(year.slice(0, 3)), 0);
      assert.equal(balance(year.slice(3, 6)), 0);
      assert.equal(balance(year), 0);
    }
  });
}

test('secondo trimestre: il saldo comunicato è al netto dei versamenti e la rettifica resta fissa', () => {
  const q2 = fiscalQuarterMonths(2025, 6);
  const invoices = [{...income, billingMonth: 5, amount: 24124.56}];
  const target = parseVatReference('3.000,00')!;
  const {reference, adjustment} = reconcileVat(435033, 100000, target);
  assert.equal(reference, 400000);
  assert.equal(adjustment, -35033);
  const delta = {year: 2025, quarter: 2, adjustmentAmount: adjustment / 100};
  const remaining = (paid: number, adjustments: typeof delta[]) => buildPeriodReport(q2, invoices,
    [{...payment, month: 6, amount: paid, payments: [{amount: paid}]}], 'fiscal', 'Europe/Rome', undefined, adjustments).totals.remainingVat;
  assert.equal(vatCents(remaining(1000, [])), 335033);
  assert.equal(remaining(1000, [delta]), 3000);
  assert.equal(remaining(1800, [delta]), 2200);
  assert.equal(remaining(4000, [delta]), 0);
  assert.equal(reconcileVat(435033, 180000, reference - 180000).adjustment, adjustment);
});

test('il segno della rettifica dipende dalla differenza tra importo F24 e residuo', () => {
  assert.equal(reconcileVat(435033, 100000, parseVatReference('3500')!).adjustment, 14967);
  assert.equal(reconcileVat(435033, 100000, 0).adjustment, -335033);
  assert.equal(reconcileVat(50000, 60000, 0).adjustment, 10000);
  assert.equal(reconcileVat(435033, 0, 300000).adjustment, -135033);
});

test('il prospetto trimestrale mantiene la rettifica F24 dopo versamenti e variazioni', () => {
  const entry = {id: 1, version: 1, calculated: 335033, reference: 300000, cancelled: false, notes: '', history: [], attachmentName: null};
  const quarter = {year: 2026, quarter: 2, companyId: 1, editable: false, calculated: 335033, settled: 0, entry};
  assert.deepEqual(vatQuarterSummary(quarter), {active: true, drift: 0, residual: 335033, adjustment: -35033, balance: 300000});
  assert.equal(vatQuarterSummary({...quarter, settled: 300000}).balance, 0);
  assert.equal(vatQuarterSummary({...quarter, calculated: 335133, settled: 300000}).balance, 100);
  assert.equal(vatQuarterSummary({...quarter, entry: {...entry, cancelled: true}}).balance, 335033);
});
