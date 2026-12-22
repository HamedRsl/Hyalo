import { normalizeSearch } from './search';

interface Column<T> {
  readonly cell: (row: T) => unknown;
  readonly sortable?: boolean;
  readonly compare?: (a: T, b: T) => number;
}

/** @internal */
export function ɵmatchesRowSearch<T>(
  row: T,
  columns: readonly Column<T>[],
  query: string,
  locale: string,
): boolean {
  return (
    !query ||
    columns.some((column) =>
      normalizeSearch(String(column.cell(row) ?? ''), locale).includes(query),
    )
  );
}

/** @internal */
export function ɵcompareTabularValues(
  a: unknown,
  b: unknown,
  collator: Intl.Collator,
  nullOrder: 'first' | 'last',
): number {
  const order = nullOrder === 'first' ? -1 : 1;
  if (a == null) return b == null ? 0 : order;
  if (b == null) return -order;
  const first = a instanceof Date ? a.getTime() : a;
  const second = b instanceof Date ? b.getTime() : b;
  return typeof first === 'number' && typeof second === 'number'
    ? first - second
    : collator.compare(String(first), String(second));
}

/** @internal */
export function ɵrowComparator<T>(
  columns: ReadonlyMap<string, Column<T>>,
  sorts: readonly { column: string; direction: 'asc' | 'desc' }[],
  locale: string,
  nullOrder: 'first' | 'last',
): (a: T, b: T) => number {
  const collator = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' });
  return (a, b) => {
    for (const sort of sorts) {
      const column = columns.get(sort.column);
      if (!column?.sortable) continue;
      const result = column.compare
        ? column.compare(a, b)
        : ɵcompareTabularValues(column.cell(a), column.cell(b), collator, nullOrder);
      if (Number.isFinite(result) && result) return result * (sort.direction === 'asc' ? 1 : -1);
    }
    return 0;
  };
}
