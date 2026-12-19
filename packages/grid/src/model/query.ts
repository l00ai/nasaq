import {
  combineFilters,
  type FilterCondition,
  type FilterExpression,
  isEmptyValue,
  isFilterGroup,
  type LoadOptions,
  type SummaryDescriptor,
  type SummaryType,
} from '@nasaq/core';
import type { ColumnFilter, GridState } from '../types';
import type { ResolvedColumn } from './columns';

/** A filter row value that is still empty does not filter anything. */
export function isActiveFilter({ op, value }: ColumnFilter): boolean {
  if (op === 'isEmpty' || op === 'isNotEmpty') return true;
  if (op === 'between') return Array.isArray(value) && value.some((item) => !isEmptyValue(item));
  return !isEmptyValue(value);
}

/** The column's own summary unless the person chose another one. */
export function summaryOf<T>(
  column: ResolvedColumn<T>,
  state: Pick<GridState, 'summaries'>,
): SummaryType | null {
  const chosen = state.summaries[column.id];
  return chosen === undefined ? (column.summary ?? null) : chosen;
}

/** The summary as the source is asked for it; none for a column that is not shown. */
export function summaryRequest<T>(
  column: ResolvedColumn<T>,
  state: Pick<GridState, 'summaries' | 'hidden'>,
): SummaryDescriptor | null {
  if (state.hidden.includes(column.id)) return null;
  const type = summaryOf(column, state);
  return type && { field: column.summaryField ?? column.field, type };
}

export function summariesOf<T>(
  columns: readonly ResolvedColumn<T>[],
  state: Pick<GridState, 'summaries' | 'hidden'>,
): SummaryDescriptor[] {
  return columns.flatMap((column) => summaryRequest(column, state) ?? []);
}

/** Everything that filters, except one column's own condition when `except` is given. */
export function buildFilter<T>(
  state: Pick<GridState, 'filters' | 'criteria'>,
  columns: readonly ResolvedColumn<T>[],
  except?: string,
): FilterExpression | undefined {
  const conditions = columns.flatMap((column): FilterCondition[] => {
    const filter = state.filters[column.id];
    if (!filter || column.id === except || !isActiveFilter(filter)) return [];
    return [{ field: column.field, type: column.type, ...filter }];
  });
  return combineFilters(...conditions, state.criteria);
}

/**
 * Puts an edited expression back into per-column filters when it is a plain "and" with one
 * condition per column, so the filter row keeps showing it. Anything richer stays whole.
 */
export function splitFilter<T>(
  expression: FilterExpression | null,
  columns: readonly ResolvedColumn<T>[],
): Pick<GridState, 'filters' | 'criteria'> {
  if (!expression) return { filters: {}, criteria: null };
  const parts =
    isFilterGroup(expression) && expression.logic === 'and' ? expression.filters : [expression];
  const filters: Record<string, ColumnFilter> = {};
  for (const part of parts) {
    const column = isFilterGroup(part) ? null : columns.find((item) => item.field === part.field);
    if (!column || isFilterGroup(part) || filters[column.id]) {
      return { filters: {}, criteria: expression };
    }
    filters[column.id] = { op: part.op, value: part.value };
  }
  return { filters, criteria: null };
}

/** Translates what is on screen into the query every data source understands. */
export function buildQuery<T>(
  state: GridState,
  columns: readonly ResolvedColumn<T>[],
  paging: boolean,
): LoadOptions {
  const filter = state.filterEnabled ? buildFilter(state, columns) : undefined;
  const summary = summariesOf(columns, state);
  const searchFields = columns
    .filter((column) => column.searchable ?? (column.type !== 'boolean' && !column.options))
    .map((column) => column.field);

  const query: LoadOptions = {};
  // Group fields lead, so a server that sorts returns each group's rows together.
  const sort = [
    ...state.groups,
    ...state.sort.filter((item) => !state.groups.some((group) => group.field === item.field)),
  ];
  if (sort.length > 0) query.sort = sort;
  if (filter) query.filter = filter;
  if (state.search) query.search = { text: state.search, fields: searchFields };
  if (summary.length > 0) query.summary = summary;
  if (paging) {
    query.skip = state.page * state.pageSize;
    query.take = state.pageSize;
  }
  return query;
}
