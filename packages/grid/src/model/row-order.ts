import { indexAtOffset, type RowKey } from '@nasaq/core';
import type { RowPlace } from '../types';
import type { GridRowModel } from './rows';

export interface RowDrop<T> {
  target: T;
  place: RowPlace;
  /** The row above which it would come; the number of rows when that is the end. */
  at: number;
}

/**
 * Who stands beside whom. With `parentOf`, the rows are a tree listed branch by branch, of
 * which filtering may have left out some; without it they are all beside one another.
 */
export function rowOrder<T>(
  rows: readonly GridRowModel<T>[],
  parentOf: (row: T) => RowKey | null = () => null,
) {
  const indexes = new Map<RowKey, number>();
  rows.forEach((row, index) => {
    if (row.kind === 'data') indexes.set(row.key, index);
  });
  /** Undefined where there is no record to ask. */
  const parentAt = (index: number) => {
    const row = rows[index];
    return row?.kind === 'data' ? parentOf(row.row) : undefined;
  };

  /** The sibling of the row at `from` whose branch holds the row at `index`, or -1. */
  function siblingAt(from: number, index: number): number {
    const parent = parentAt(from);
    let at = rows[index]?.kind === 'detail' ? index - 1 : index;
    for (;;) {
      const own = parentAt(at);
      if (own === undefined) return -1;
      if (own === parent) return at;
      const above = own === null ? -1 : (indexes.get(own) ?? -1);
      // A parent comes before its children; anything else would go round in circles.
      if (above < 0 || above >= at) return -1;
      at = above;
    }
  }

  /** Where the branch of the row at `from` ends: the index after its last row. */
  function branchEnd(from: number): number {
    let end = from + 1;
    while (end < rows.length && siblingAt(from, end) === from) end++;
    return end;
  }

  return {
    branchEnd,

    /** The sibling before or after the row at `from`, or -1. */
    neighbour(from: number, step: 1 | -1): number {
      for (
        let at = step > 0 ? branchEnd(from) : from - 1;
        at >= 0 && at < rows.length;
        at += step
      ) {
        const sibling = siblingAt(from, at);
        if (sibling >= 0) return sibling;
      }
      return -1;
    },

    /** What letting go at `y` would do to the row at `from`; null when that is nothing. */
    dropAt(from: number, y: number, offsets: Float64Array): RowDrop<T> | null {
      const sibling = siblingAt(from, indexAtOffset(offsets, y));
      const target = rows[sibling];
      if (target?.kind !== 'data') return null;
      const end = branchEnd(sibling);
      const middle = ((offsets[sibling] as number) + (offsets[end] as number)) / 2;
      const place = y < middle ? 'before' : 'after';
      const at = place === 'before' ? sibling : end;
      // Over its own branch, or beside it: it is already there.
      if (at >= from && at <= branchEnd(from)) return null;
      return { target: target.row, place, at };
    },
  };
}
