import {
  type DataSource,
  type GroupNode,
  groupRows,
  type RowKey,
  type SortDescriptor,
  type SummaryDescriptor,
} from '@nasaq/core';
import type { RemoteRequest } from './remote-rows';

export type GridRowModel<T> =
  | {
      kind: 'group';
      id: string;
      node: GroupNode<T>;
      expanded: boolean;
      /** Set when what is shown is out of date. */
      request?: RemoteRequest;
    }
  | { kind: 'data'; id: string; key: RowKey; row: T; request?: RemoteRequest }
  /** A place in the list whose content is still on the server. */
  | { kind: 'loading'; id: string; request: RemoteRequest; isRecord: boolean }
  /** Always directly after its master row. */
  | { kind: 'detail'; id: string; row: T };

/** `flipped` holds the groups that differ from `byDefault`, so new groups behave too. */
export interface Expansion {
  byDefault: boolean;
  flipped: ReadonlySet<string>;
}

export interface RowModelOptions<T> {
  source: Pick<DataSource<T>, 'keyOf'>;
  groups: readonly SortDescriptor[];
  sort: readonly SortDescriptor[];
  summary: readonly SummaryDescriptor[];
  expansion: Expansion;
  /** Ids of the master rows whose detail is open. */
  openDetails: ReadonlySet<string>;
}

/** Flattens groups into the single list that is virtualized and navigated. */
export function buildRows<T>(data: readonly T[], options: RowModelOptions<T>): GridRowModel<T>[] {
  const { source, groups, sort, summary, expansion, openDetails } = options;
  const result: GridRowModel<T>[] = [];
  const pushRows = (rows: readonly T[]) => {
    for (const row of rows) {
      const key = source.keyOf(row);
      const id = `${typeof key}:${key}`;
      result.push({ kind: 'data', id, key, row });
      if (openDetails.has(id)) result.push({ kind: 'detail', id: `detail:${id}`, row });
    }
  };
  if (groups.length === 0) {
    pushRows(data);
    return result;
  }
  const visit = (nodes: GroupNode<T>[]) => {
    for (const node of nodes) {
      const expanded = expansion.byDefault !== expansion.flipped.has(node.id);
      result.push({ kind: 'group', id: node.id, node, expanded });
      if (!expanded) continue;
      if (node.groups) visit(node.groups);
      else pushRows(node.rows);
    }
  };
  visit(groupRows(data, { groups, sort, summary }));
  return result;
}
