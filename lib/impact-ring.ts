import type {ImpactRow} from './report-impact';

export const impactLimit = 5;

// Amounts are cents, ordered by report rank. Filtering never changes the base.
export function impactRing(rows: Pick<ImpactRow, 'total'>[], denominator: number) {
  if (denominator <= 0 || !rows.length || rows.some(row => row.total < 0)) return null;
  const amounts = rows.slice(0, impactLimit).map(row => row.total);
  if (rows.length > impactLimit) {
    amounts.push(rows.slice(impactLimit).reduce((sum, row) => sum + row.total, 0));
  }
  let offset = 0;
  const slices = amounts.map((amount, index) => {
    const slice = {amount, index, offset};
    offset += amount;
    return slice;
  });
  if (!offset || offset > denominator) return null;
  return {
    slices: slices.filter(slice => slice.amount > 0),
    remaining: denominator - offset,
    leading: amounts.slice(0, 3).reduce((sum, amount) => sum + amount, 0),
  };
}
