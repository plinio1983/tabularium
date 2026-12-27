import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { lastDayOfMonthInput } from "../components/ExpenseForm";

test("calcola la fine del mese per le competenze degli stipendi", () => {
  assert.equal(lastDayOfMonthInput("2026-07"), "2026-07-31");
  assert.equal(lastDayOfMonthInput("2026-02"), "2026-02-28");
  assert.equal(lastDayOfMonthInput("2028-02"), "2028-02-29");
});


test("il periodo contabile del saldo IVA non modifica la scadenza", () => {
  const form = readFileSync("components/ExpenseForm.tsx", "utf8");
  assert.match(form, /isVatSettlement \? <MonthField[^>]*onChange=\{setBillingPeriod\}/);
  assert.doesNotMatch(form, /lastDayOfMonthInput\(billingPeriod\)/);
});
