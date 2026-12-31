import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

test('il menu della spesa apre la regola collegata e mantiene la modifica singola', () => {
    const page = readFileSync('app/expenses/[id]/page.tsx', 'utf8');
    assert.match(page, /hasWorkspaceRole\(current.membership.role, workspaceOperationalRoles\)\s*\? expense.recurringExpenseId : null/);
    assert.match(page, /secondary=\{<>\s*\{recurringExpenseId \? <button[^>]+data-recurring-expense-detail-edit-id=\{recurringExpenseId\}>\s*<span[^>]*>↻<\/span> \{tr\('editRecurrence'\)\}/);
    assert.match(page, /data-expense-detail-edit-id=\{expense.id\}/);
});

test('il menu dell’incasso passa la regola originale al form della ricorrenza', () => {
    const page = readFileSync('app/incomes/[id]/page.tsx', 'utf8');
    assert.match(page, /const rule = income.recurringIncome;/);
    assert.match(page, /secondary=\{<>\s*\{recurringIncome \? <RecurringIncomeEditModal items=\{\[recurringIncome\]\}/);
    assert.match(page, /data-recurring-income-edit-id=\{recurringIncome.id\}>\s*<span[^>]*>↻<\/span> \{tr\('editRecurrence'\)\}/);
    assert.match(page, /data-income-edit-id=\{income.id\}/);
});
