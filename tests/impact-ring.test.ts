import test from 'node:test';
import assert from 'node:assert/strict';
import {impactRing} from '../lib/impact-ring';

const rows = [2500, 1500, 1000, 400, 300, 200, 100].map(total => ({total}));

test('anello con primi tre, cinque nomi, altri e residuo in centesimi', () => {
  const ring = impactRing(rows, 10000)!;
  assert.equal(ring.leading, 5000);
  assert.equal(ring.remaining, 4000);
  assert.deepEqual(ring.slices.at(-1), {index: 5, amount: 300, offset: 5700});
  assert.equal(impactRing(rows, 6000)!.remaining, 0);
});

test('la selezione mantiene la base e gli indici delle righe', () => {
  const ring = impactRing([rows[1], {total: 0}], 6000)!;
  assert.equal(ring.leading, 1500);
  assert.equal(ring.remaining, 4500);
  assert.deepEqual(ring.slices, [{amount: 1500, index: 0, offset: 0}]);
  assert.equal(impactRing([rows[1]], 1500)!.remaining, 0);
});

test('nessuna ripartizione per dati assenti, negativi o superiori alla base', () => {
  assert.equal(impactRing([], 1000), null);
  assert.equal(impactRing([{total: 0}], 1000), null);
  assert.equal(impactRing(rows, 0), null);
  assert.equal(impactRing([...rows, {total: -1}], 10000), null);
  assert.equal(impactRing(rows, 5999), null);
});
