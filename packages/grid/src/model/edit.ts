import { getValue } from '@nasaq/core';
import type { ResolvedColumn } from './columns';

export type Draft = Record<string, unknown>;

/** `row` is null for a new row, where every column that can be edited at all is open. */
export function isEditable<T>(column: ResolvedColumn<T>, row: T | null): boolean {
  const { editable = true } = column;
  return typeof editable === 'function' ? row === null || editable(row) : editable;
}

export function editableColumns<T>(
  columns: readonly ResolvedColumn<T>[],
  row: T | null,
): ResolvedColumn<T>[] {
  return columns.filter((column) => isEditable(column, row));
}

/** `columns` are the editable ones. */
export function createDraft<T>(
  columns: readonly ResolvedColumn<T>[],
  row: Partial<T> | null,
): Draft {
  return Object.fromEntries(
    columns.map(({ field, type, options }) => {
      const empty =
        options || type === 'number' || type === 'date' ? null : type === 'boolean' ? false : '';
      return [field, getValue(row, field) ?? empty];
    }),
  );
}

/** Only what changed, with `customer.name` folded back into a copy of `customer`. */
export function draftChanges<T>(original: Partial<T> | null, draft: Draft): Partial<T> {
  const changes: Record<string, unknown> = {};
  for (const [field, value] of Object.entries(draft)) {
    if (original && Object.is(getValue(original, field) ?? null, value === '' ? null : value))
      continue;
    if (original && Object.is(getValue(original, field), value)) continue;
    const path = original && field in original ? [field] : field.split('.');
    let target = changes;
    let current: unknown = original;
    for (const part of path.slice(0, -1)) {
      current = getValue(current, part);
      target[part] ??= { ...((current as object | undefined) ?? {}) };
      target = target[part] as Record<string, unknown>;
    }
    target[path.at(-1) as string] = value;
  }
  return changes as Partial<T>;
}
