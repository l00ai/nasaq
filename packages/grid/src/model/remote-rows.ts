import type {
  DataSource,
  FilterCondition,
  FilterExpression,
  GroupLoadResult,
  GroupSummary,
  SortDescriptor,
} from '@nasaq/core';
import { combineFilters } from '@nasaq/core';
import type { Expansion, GridRowModel } from './rows';

/** One step into a group: a field and the value it has there. */
export interface GroupStep {
  field: string;
  value: GroupSummary['value'];
}

/** What to fetch to replace placeholders: a block of the groups, or of the rows, in a path. */
export interface RemoteRequest {
  kind: 'groups' | 'rows';
  path: readonly GroupStep[];
  block: number;
}

export const BLOCK_SIZE = 100;

/** Answers received so far for one question (filter, sorting, grouping). */
export interface RemoteCache<T> {
  groups: Map<string, GroupLoadResult>;
  rows: Map<string, readonly T[]>;
  /** Rows without grouping; null until the first block arrives. */
  count: number | null;
  /** Earlier answers to the same question, shown while fresh ones are on their way. */
  stale: RemoteCache<T> | null;
}

export const emptyCache = <T>(stale: RemoteCache<T> | null): RemoteCache<T> => ({
  groups: new Map(),
  rows: new Map(),
  count: null,
  stale: stale && { ...stale, stale: null },
});

export const pathKey = (path: readonly GroupStep[]) =>
  JSON.stringify(path.map(({ field, value }) => [field, value]));
export const requestKey = ({ kind, path, block }: RemoteRequest) =>
  `${kind}:${block}:${pathKey(path)}`;
/** The request everything else follows from. */
export const rootRequest = (isGrouped: boolean): RemoteRequest => ({
  kind: isGrouped ? 'groups' : 'rows',
  path: [],
  block: 0,
});

/** The rows of a group are those that match its whole path. */
export function pathFilter(
  path: readonly GroupStep[],
  filter: FilterExpression | undefined,
): FilterExpression | undefined {
  const steps = path.map(
    ({ field, value }): FilterCondition =>
      // Exact, because groups keep apart what a person's filter would treat as equal.
      value === null ? { field, op: 'isEmpty' } : { field, op: 'eq', value, exact: true },
  );
  return combineFilters(...steps, filter);
}

export interface RemoteRowsOptions<T> {
  source: Pick<DataSource<T>, 'keyOf'>;
  cache: RemoteCache<T>;
  groups: readonly SortDescriptor[];
  expansion: Expansion;
  openDetails: ReadonlySet<string>;
}

/** Whether there is enough to draw something other than a blank page. */
export function hasRoot<T>(cache: RemoteCache<T>, isGrouped: boolean): boolean {
  const own = isGrouped ? cache.groups.has(requestKey(rootRequest(true))) : cache.count !== null;
  return own || (cache.stale !== null && hasRoot(cache.stale, isGrouped));
}

/** Lists every row, with placeholders for those that have not been fetched. */
export function buildRemoteRows<T>(options: RemoteRowsOptions<T>): GridRowModel<T>[] {
  const { source, cache, groups, expansion, openDetails } = options;
  const result: GridRowModel<T>[] = [];

  function pushRows(path: readonly GroupStep[], count: number) {
    const key = pathKey(path);
    for (let first = 0; first < count; first += BLOCK_SIZE) {
      const request: RemoteRequest = { kind: 'rows', path, block: first / BLOCK_SIZE };
      const id = requestKey(request);
      const fresh = cache.rows.get(id);
      const block = fresh ?? cache.stale?.rows.get(id);
      for (let i = 0; i < Math.min(BLOCK_SIZE, count - first); i++) {
        const row = block?.[i];
        if (row === undefined) {
          result.push({
            kind: 'loading',
            id: `loading:${first + i}${key}`,
            request,
            isRecord: true,
          });
          continue;
        }
        const rowKey = source.keyOf(row);
        const rowId = `${typeof rowKey}:${rowKey}`;
        result.push({ kind: 'data', id: rowId, key: rowKey, row, ...(fresh ? {} : { request }) });
        if (openDetails.has(rowId)) result.push({ kind: 'detail', id: `detail:${rowId}`, row });
      }
    }
  }

  function visit(path: readonly GroupStep[]) {
    const level = path.length;
    const field = groups[level]?.field;
    if (field === undefined) return;
    const groupsIn = (block: number) => {
      const request: RemoteRequest = { kind: 'groups', path, block };
      const id = requestKey(request);
      const fresh = cache.groups.get(id);
      return { request, fresh, shown: fresh ?? cache.stale?.groups.get(id) };
    };
    const first = groupsIn(0);
    // Until the first block says how many there are, one line stands for all of them.
    const total = first.shown?.totalCount ?? 1;
    for (let start = 0; start < total; start += BLOCK_SIZE) {
      const { request, fresh, shown } = start === 0 ? first : groupsIn(start / BLOCK_SIZE);
      for (let i = 0; i < Math.min(BLOCK_SIZE, total - start); i++) {
        const found = shown?.groups[i];
        if (!found) {
          const id = `loading:${start + i}${pathKey(path)}`;
          result.push({ kind: 'loading', id, request, isRecord: false });
          continue;
        }
        const { value, count, summary } = found;
        const own = [...path, { field, value }];
        const id = pathKey(own);
        const expanded = expansion.byDefault !== expansion.flipped.has(id);
        result.push({
          kind: 'group',
          id,
          expanded,
          node: { id, field, value, level, count, summary, groups: null, rows: [] },
          ...(fresh ? {} : { request }),
        });
        if (!expanded) continue;
        if (level + 1 < groups.length) visit(own);
        else pushRows(own, count);
      }
    }
  }

  if (groups.length > 0) visit([]);
  else pushRows([], cache.count ?? cache.stale?.count ?? 0);
  return result;
}
