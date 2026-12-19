import { compareValues, isEmptyValue, type SortDirection, type SummaryType } from '@nasaq/core';

export type DimensionKey = string | number | boolean | null;

export interface Dimension<T> {
  id: string;
  read(row: T): DimensionKey;
  dir: SortDirection;
  /** Orders by a summary on the other axis instead of by the value itself. */
  summarySort?: { by: string; measure: number } | undefined;
}

export interface Measure<T> {
  read(row: T): unknown;
  type: SummaryType;
}

/** A value of one field within its parent's value; the root stands for the grand total. */
export interface PivotNode {
  /** Unique across both axes, and stable when the data changes. */
  id: string;
  index: number;
  /** −1 for the root. */
  level: number;
  dimension: string | null;
  value: DimensionKey;
  parent: PivotNode | null;
  children: PivotNode[];
}

/** Sum, count, minimum and maximum, from which every summary type follows. */
const SLOTS = 4;

export interface PivotResult {
  rows: PivotNode;
  columns: PivotNode;
  /** The summary where a row and a column meet; null when there is nothing to summarize. */
  value(row: PivotNode, column: PivotNode, measure: number): number | null;
  findRow(id: string): PivotNode | undefined;
  findColumn(id: string): PivotNode | undefined;
}

export interface PivotQuery<T> {
  rows: readonly Dimension<T>[];
  columns: readonly Dimension<T>[];
  measures: readonly Measure<T>[];
}

class Axis {
  readonly root: PivotNode = {
    id: '',
    index: 0,
    level: -1,
    dimension: null,
    value: null,
    parent: null,
    children: [],
  };
  readonly nodes = new Map<string, PivotNode>();
  readonly #lookup: Map<DimensionKey, PivotNode>[] = [new Map()];

  child(parent: PivotNode, dimension: string, value: DimensionKey): PivotNode {
    const siblings = this.#lookup[parent.index] as Map<DimensionKey, PivotNode>;
    let node = siblings.get(value);
    if (!node) {
      node = {
        // JSON keeps "1" and 1 apart, and paths unambiguous whatever a value contains.
        id: `${parent.id}/${JSON.stringify([dimension, value])}`,
        index: this.#lookup.length,
        level: parent.level + 1,
        dimension,
        value,
        parent,
        children: [],
      };
      siblings.set(value, node);
      parent.children.push(node);
      this.#lookup.push(new Map());
      this.nodes.set(node.id, node);
    }
    return node;
  }
}

/** Walks the records once, adding each to every total it belongs to. */
export function buildPivot<T>(records: readonly T[], query: PivotQuery<T>): PivotResult {
  const { rows, columns, measures } = query;
  const rowAxis = new Axis();
  const columnAxis = new Axis();
  const cells: Map<number, number[]>[] = [];
  const rowPath: PivotNode[] = [rowAxis.root];
  const columnPath: PivotNode[] = [columnAxis.root];
  const amounts = measures.map(() => Number.NaN);
  const counted = measures.map(() => false);

  for (const record of records) {
    for (let i = 0; i < rows.length; i++) {
      const dimension = rows[i] as Dimension<T>;
      rowPath[i + 1] = rowAxis.child(rowPath[i] as PivotNode, dimension.id, dimension.read(record));
    }
    for (let i = 0; i < columns.length; i++) {
      const dimension = columns[i] as Dimension<T>;
      columnPath[i + 1] = columnAxis.child(
        columnPath[i] as PivotNode,
        dimension.id,
        dimension.read(record),
      );
    }
    for (let m = 0; m < measures.length; m++) {
      const { read, type } = measures[m] as Measure<T>;
      const raw = read(record);
      const isFilled = !isEmptyValue(raw);
      amounts[m] = type === 'count' ? 1 : isFilled ? Number(raw) : Number.NaN;
      counted[m] = type === 'count' ? isFilled : !Number.isNaN(amounts[m]);
    }
    for (const row of rowPath) {
      let line = cells[row.index];
      if (!line) {
        line = new Map();
        cells[row.index] = line;
      }
      for (const column of columnPath) {
        let cell = line.get(column.index);
        if (!cell) {
          cell = [];
          for (let m = 0; m < measures.length; m++) {
            cell.push(0, 0, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY);
          }
          line.set(column.index, cell);
        }
        for (let m = 0; m < measures.length; m++) {
          if (!counted[m]) continue;
          const amount = amounts[m] as number;
          const at = m * SLOTS;
          cell[at] = (cell[at] as number) + amount;
          cell[at + 1] = (cell[at + 1] as number) + 1;
          if (amount < (cell[at + 2] as number)) cell[at + 2] = amount;
          if (amount > (cell[at + 3] as number)) cell[at + 3] = amount;
        }
      }
    }
  }

  function value(row: PivotNode, column: PivotNode, measure: number): number | null {
    const cell = cells[row.index]?.get(column.index);
    const type = measures[measure]?.type;
    if (!cell || !type) return null;
    const at = measure * SLOTS;
    const count = cell[at + 1] as number;
    if (count === 0) return null;
    if (type === 'count') return count;
    if (type === 'sum') return cell[at] as number;
    if (type === 'avg') return (cell[at] as number) / count;
    return cell[type === 'min' ? at + 2 : at + 3] as number;
  }

  function order(
    parent: PivotNode,
    dimensions: readonly Dimension<T>[],
    other: Axis,
    read: (node: PivotNode, opposite: PivotNode, measure: number) => number | null,
  ) {
    const dimension = dimensions[parent.level + 1];
    if (!dimension) return;
    const sign = dimension.dir === 'desc' ? -1 : 1;
    const { summarySort } = dimension;
    const opposite =
      summarySort && (summarySort.by === '' ? other.root : other.nodes.get(summarySort.by));
    parent.children.sort((a, b) => {
      if (summarySort && opposite) {
        const left = read(a, opposite, summarySort.measure);
        const right = read(b, opposite, summarySort.measure);
        if (left !== right) {
          if (left === null) return 1;
          if (right === null) return -1;
          return (left - right) * sign;
        }
      }
      if (a.value === null) return 1;
      if (b.value === null) return -1;
      return compareValues(a.value, b.value) * sign;
    });
    for (const child of parent.children) order(child, dimensions, other, read);
  }
  order(rowAxis.root, rows, columnAxis, value);
  order(columnAxis.root, columns, rowAxis, (node, opposite, m) => value(opposite, node, m));

  return {
    rows: rowAxis.root,
    columns: columnAxis.root,
    value,
    findRow: (id) => (id === '' ? rowAxis.root : rowAxis.nodes.get(id)),
    findColumn: (id) => (id === '' ? columnAxis.root : columnAxis.nodes.get(id)),
  };
}

/** The node's ancestors and itself, outermost first, without the root. */
export function pathOf(node: PivotNode): PivotNode[] {
  const path: PivotNode[] = [];
  for (let at: PivotNode | null = node; at && at.level >= 0; at = at.parent) path.unshift(at);
  return path;
}
