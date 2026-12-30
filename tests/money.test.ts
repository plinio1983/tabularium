import assert from 'node:assert/strict';
import test from 'node:test';
import {compactEuro} from '../lib/money';

test('le etichette compatte in euro mostrano un decimale solo se necessario', () => {
  const {minimumFractionDigits, maximumFractionDigits} = compactEuro.resolvedOptions();
  assert.equal(minimumFractionDigits, 0);
  assert.equal(maximumFractionDigits, 1);
  assert.match(compactEuro.format(0), /^0\s€$/);
  assert.match(compactEuro.format(-12.34), /^-12,3\s€$/);
  for (const value of [1000, 1000000]) {
    assert.ok(!compactEuro.formatToParts(value).some(part => part.type === 'fraction'));
  }
});
