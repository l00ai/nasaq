import type { FilterExpression, SortDescriptor, SummaryType } from '@nasaq/core';
import type { ColumnFilter, DataGridProps, GridState, PinSide } from '../types';
import { orderColumns, type ResolvedColumn } from './columns';

export type GridAction =
  | { type: 'sort'; field: string; dir: 'asc' | 'desc' | null; additive?: boolean }
  | { type: 'toggleSort'; field: string; additive?: boolean }
  | { type: 'group'; field: string; on: boolean }
  | { type: 'filter'; id: string; filter: ColumnFilter | null }
  | {
      type: 'applyFilter';
      filters: Record<string, ColumnFilter>;
      criteria: FilterExpression | null;
    }
  | { type: 'enableFilter'; enabled: boolean }
  | { type: 'clearFilters' }
  | { type: 'summary'; id: string; summary: SummaryType | null }
  | { type: 'toggle'; panel: 'showGroupPanel' | 'showFilterRow' | 'showFindPanel' }
  | { type: 'widths'; widths: Record<string, number> }
  | { type: 'groupDirection'; field: string }
  | { type: 'search'; text: string }
  | { type: 'page'; page: number }
  | { type: 'pageSize'; pageSize: number }
  | { type: 'resize'; id: string; width: number | null }
  | { type: 'pin'; id: string; side: PinSide | null }
  | { type: 'hide'; id: string; hidden: boolean }
  /** Places `id` where `target` is. `ids` is the current order of every column. */
  | { type: 'move'; id: string; target: string; ids: string[] }
  | { type: 'resetLayout'; hidden: string[] };

function nextSort(
  current: SortDescriptor[],
  field: string,
  dir: 'asc' | 'desc' | null,
  additive = false,
): SortDescriptor[] {
  const index = current.findIndex((item) => item.field === field);
  if (dir === null) return additive ? current.filter((item) => item.field !== field) : [];
  if (!additive) return [{ field, dir }];
  return index < 0 ? [...current, { field, dir }] : current.with(index, { field, dir });
}

export function gridReducer(state: GridState, action: GridAction): GridState {
  switch (action.type) {
    case 'sort':
      return { ...state, sort: nextSort(state.sort, action.field, action.dir, action.additive) };
    case 'toggleSort': {
      const { field, additive } = action;
      const current = state.sort.find((item) => item.field === field)?.dir;
      const dir = current === undefined ? 'asc' : current === 'asc' ? 'desc' : null;
      return { ...state, sort: nextSort(state.sort, field, dir, additive) };
    }
    case 'group': {
      const groups = state.groups.filter((group) => group.field !== action.field);
      if (action.on) groups.push({ field: action.field, dir: 'asc' });
      return { ...state, groups, page: 0 };
    }
    case 'filter': {
      const { [action.id]: _removed, ...others } = state.filters;
      const filters = action.filter ? { ...others, [action.id]: action.filter } : others;
      return { ...state, filters, filterEnabled: true, page: 0 };
    }
    case 'applyFilter': {
      const { filters, criteria } = action;
      return { ...state, filters, criteria, filterEnabled: true, page: 0 };
    }
    case 'enableFilter':
      return { ...state, filterEnabled: action.enabled, page: 0 };
    case 'clearFilters':
      return { ...state, filters: {}, criteria: null, filterEnabled: true, page: 0 };
    case 'summary':
      return { ...state, summaries: { ...state.summaries, [action.id]: action.summary } };
    case 'toggle':
      return { ...state, [action.panel]: !state[action.panel] };
    case 'widths':
      return { ...state, widths: { ...state.widths, ...action.widths } };
    case 'groupDirection':
      return {
        ...state,
        groups: state.groups.map((group) =>
          group.field === action.field
            ? { ...group, dir: group.dir === 'asc' ? 'desc' : 'asc' }
            : group,
        ),
      };
    case 'search':
      return { ...state, search: action.text, page: 0 };
    case 'page':
      return { ...state, page: Math.max(0, action.page) };
    case 'pageSize':
      // Keep the first visible row on screen instead of jumping back to the beginning.
      return {
        ...state,
        pageSize: action.pageSize,
        page: Math.floor((state.page * state.pageSize) / action.pageSize),
      };
    case 'resize': {
      const { [action.id]: _removed, ...widths } = state.widths;
      return {
        ...state,
        widths: action.width === null ? widths : { ...widths, [action.id]: action.width },
      };
    }
    case 'pin':
      return { ...state, pinned: { ...state.pinned, [action.id]: action.side } };
    case 'hide': {
      const hidden = state.hidden.filter((id) => id !== action.id);
      return { ...state, hidden: action.hidden ? [...hidden, action.id] : hidden };
    }
    case 'move': {
      const from = action.ids.indexOf(action.id);
      const to = action.ids.indexOf(action.target);
      if (from < 0 || to < 0 || from === to) return state;
      const order = action.ids.toSpliced(from, 1).toSpliced(to, 0, action.id);
      return { ...state, order };
    }
    case 'resetLayout':
      return { ...state, order: [], widths: {}, pinned: {}, hidden: action.hidden };
  }
}

/** Where the person is (page, search) is not remembered; how they like the grid is. */
const TRANSIENT = new Set(['page', 'search']);

export function createState<T>(
  props: Pick<
    DataGridProps<T>,
    | 'defaultSort'
    | 'defaultGroups'
    | 'defaultFilters'
    | 'pageSize'
    | 'storageKey'
    | 'groupPanel'
    | 'findPanel'
    | 'filterRow'
    | 'groupable'
    | 'initialState'
  >,
  columns: readonly ResolvedColumn<T>[],
): GridState {
  const initial: GridState = {
    sort: props.defaultSort ?? [],
    groups: props.defaultGroups ?? [],
    filters: props.defaultFilters ?? {},
    criteria: null,
    filterEnabled: true,
    search: '',
    summaries: {},
    showGroupPanel: props.groupPanel ?? props.groupable ?? true,
    showFilterRow: props.filterRow ?? false,
    showFindPanel: props.findPanel ?? true,
    order: [],
    hidden: columns.filter((column) => column.hidden).map((column) => column.id),
    widths: {},
    pinned: {},
    page: 0,
    pageSize: props.pageSize || 20,
  };
  const stored = { ...readState(props.storageKey), ...props.initialState };

  // The code may have changed since the state was saved: drop references to lost columns.
  const ids = new Set(columns.map((column) => column.id));
  const fields = new Set<string>(columns.map((column) => column.field));
  const merged: GridState = { ...initial, ...stored };
  return {
    ...merged,
    sort: merged.sort.filter((item) => fields.has(item.field)),
    groups: merged.groups.filter((item) => fields.has(item.field)),
    filters: Object.fromEntries(Object.entries(merged.filters).filter(([id]) => ids.has(id))),
    order: merged.order.length
      ? orderColumns(columns, merged.order).map((column) => column.id)
      : [],
  };
}

function readState(storageKey: string | undefined): Partial<GridState> | null {
  if (!storageKey) return null;
  try {
    return JSON.parse(localStorage.getItem(storageKey) ?? 'null') as Partial<GridState> | null;
  } catch {
    return null;
  }
}

export function writeState(storageKey: string, state: GridState): void {
  try {
    const stored = Object.entries(state).filter(([key]) => !TRANSIENT.has(key));
    localStorage.setItem(storageKey, JSON.stringify(Object.fromEntries(stored)));
  } catch {
    // Storage is a convenience: the grid keeps working without it.
  }
}
