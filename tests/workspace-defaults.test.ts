import assert from 'node:assert/strict';
import test from 'node:test';
import {
  defaultBanks,
  defaultCategories,
  defaultIncomeCategories,
  defaultIncomeSalesChannels,
  defaultPaymentMethods,
  normalizeTaxAuthorityName,
  orderPaymentMethods
} from '../lib/workspace-defaults';

test('gli enti predefiniti mantengono lo stesso nome anche con maiuscole e spazi diversi', () => {
  assert.equal(normalizeTaxAuthorityName('Camera di commercio'), 'Camera di Commercio');
  assert.equal(normalizeTaxAuthorityName(' CAMERA  DI COMMERCIO '), 'Camera di Commercio');
  assert.equal(normalizeTaxAuthorityName('Camera di commercio di Roma'), 'Camera di commercio di Roma');
});

test('the new workspace catalog contains the requested values', () => {
  assert.deepEqual(defaultCategories.map(([, name]) => name), [
    'Predefinita',
    'Tasse/Imposte',
    'Merce/Forniture',
    'Spedizioni',
    'Assicurazioni',
    'Servizi Bancari',
    'Servizi Web/Networking',
    'Articoli di supporto',
    'Altri Servizi'
  ]);
  assert.deepEqual(defaultBanks.map(([name]) => name), ['Hype', 'Revolut', 'Cassa']);
  assert.deepEqual(defaultIncomeCategories, [['DEFAULT', 'Predefinita', '•']]);
  assert.deepEqual(defaultIncomeSalesChannels.map(([, name]) => name), [
    'Retail Shop',
    'Retail Web',
    'Wholesale',
    'Predefinito'
  ]);
  assert.deepEqual(defaultPaymentMethods.map(([name]) => name), [
    'Cash',
    'Bonifico',
    'Carta',
    'Modello F24',
    'Addebito RID',
    'PayPal',
    'Cripto',
    'Altro metodo'
  ]);
});

test('Cash is the initial default for expenses and incomes', () => {
  const cash = defaultPaymentMethods.find(([name]) => name === 'Cash');
  assert.equal(cash?.[3], true);
  assert.equal(cash?.[4], true);
});

test('a configured method is ordered first for its movement kind', () => {
  const methods = [
    {id: 1, name: 'Cash', kind: 'BOTH', isExpenseDefault: false, isIncomeDefault: false},
    {id: 2, name: 'Bonifico', kind: 'BOTH', isExpenseDefault: true, isIncomeDefault: false}
  ];
  assert.equal(orderPaymentMethods(methods, 'EXPENSE')[0]?.id, 2);
  assert.equal(orderPaymentMethods(methods, 'INCOME')[0]?.id, 1);
});
