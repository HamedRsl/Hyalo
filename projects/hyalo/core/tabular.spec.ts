import { ɵrowComparator } from './tabular';

it('skips non-finite comparisons and respects per-table null ordering', () => {
  const cell = (value: number | null): number | null => value;
  const columns = new Map([
    ['bad', { sortable: true, cell, compare: () => Infinity }],
    ['value', { sortable: true, cell }],
  ]);
  const sorts = [
    { column: 'bad', direction: 'asc' },
    { column: 'value', direction: 'asc' },
  ] as const;
  const compare = (order: 'first' | 'last') =>
    ɵrowComparator<number | null>(columns, sorts, 'en', order);
  expect([2, null, 1].sort(compare('first'))).toEqual([null, 1, 2]);
  expect([2, null, 1].sort(compare('last'))).toEqual([1, 2, null]);
});
