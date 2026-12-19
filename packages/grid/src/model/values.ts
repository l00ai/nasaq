import { compareValues, getValue, isEmptyValue, toDateKey } from '@nasaq/core';
import type { ResolvedColumn } from './columns';

export interface DistinctValue {
  value: unknown;
  /** Unknown when the choices come from the column instead of the data. */
  count?: number;
}

/** The values found in a column, for lists to choose from; empty ones come first. */
export function distinctValues<T>(rows: readonly T[], column: ResolvedColumn<T>): DistinctValue[] {
  const found = new Map<string, DistinctValue>();
  for (const row of rows) {
    const raw = getValue(row, column.field);
    const value = isEmptyValue(raw) ? null : column.type === 'date' ? toDateKey(raw) : raw;
    const key = JSON.stringify(value);
    const known = found.get(key);
    if (known) known.count = (known.count ?? 0) + 1;
    else found.set(key, { value, count: 1 });
  }
  return [...found.values()].sort((a, b) => {
    if (a.value === null || b.value === null) return a.value === null ? -1 : 1;
    return compareValues(a.value, b.value);
  });
}
