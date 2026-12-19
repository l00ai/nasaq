import { sortRows, summarize } from './query';
import type { SortDescriptor, SummaryDescriptor, SummaryValues } from './types';
import { getValue, isEmptyValue, toDateKey } from './value';

export interface GroupNode<T> {
  /** Unique path, stable across reloads; used to remember what is expanded. */
  id: string;
  field: string;
  value: unknown;
  level: number;
  count: number;
  summary: SummaryValues;
  /** Child groups, or `null` on the innermost level. */
  groups: GroupNode<T>[] | null;
  rows: T[];
}

export interface GroupOptions {
  groups: readonly SortDescriptor[];
  sort?: readonly SortDescriptor[];
  summary?: readonly SummaryDescriptor[];
}

function identity(value: unknown): string {
  if (isEmptyValue(value)) return 'empty';
  if (value instanceof Date) return `date:${toDateKey(value)}`;
  return `${typeof value}:${String(value)}`;
}

function build<T>(
  rows: T[],
  options: GroupOptions,
  level: number,
  parentId: string,
): GroupNode<T>[] {
  const field = options.groups[level]?.field;
  if (field === undefined) return [];
  const buckets = new Map<string, { value: unknown; rows: T[] }>();
  for (const row of rows) {
    const value = getValue(row, field);
    const key = identity(value);
    const bucket = buckets.get(key);
    if (bucket) bucket.rows.push(row);
    else buckets.set(key, { value, rows: [row] });
  }
  const isLeaf = level === options.groups.length - 1;
  return Array.from(buckets, ([key, bucket]) => {
    // JSON keeps paths unambiguous even when a value contains the separator.
    const id = `${parentId}/${JSON.stringify([field, key])}`;
    return {
      id,
      field,
      value: bucket.value,
      level,
      count: bucket.rows.length,
      summary: summarize(bucket.rows, options.summary ?? []),
      groups: isLeaf ? null : build(bucket.rows, options, level + 1, id),
      rows: bucket.rows,
    };
  });
}

export function groupRows<T>(rows: readonly T[], options: GroupOptions): GroupNode<T>[] {
  const sorted = sortRows(rows, [...options.groups, ...(options.sort ?? [])]);
  return build(sorted, options, 0, '');
}
