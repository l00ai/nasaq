import type { SortDirection, SummaryType } from '@nasaq/core';
import type { PivotArea, PivotDisplay, PivotOption, PivotState, SummarySort } from '../types';
import type { ResolvedField } from './fields';

export const AREAS: readonly PivotArea[] = ['filter', 'column', 'row', 'data'];

export type PivotAction =
  /** `area: null` returns the field to the list. Without `index`, it goes last. */
  | { type: 'move'; id: string; area: PivotArea | null; index?: number }
  | { type: 'sort'; id: string; dir: SortDirection }
  | { type: 'summarySort'; id: string; sort: SummarySort | null }
  | { type: 'exclude'; id: string; keys: readonly string[] }
  | { type: 'clearFilter' }
  | { type: 'summary'; id: string; summary: SummaryType }
  | { type: 'display'; id: string; display: PivotDisplay }
  | { type: 'toggleNode'; id: string }
  | { type: 'collapse'; ids: string[] }
  | { type: 'expand'; ids: string[] | null }
  | { type: 'widths'; widths: Record<string, number> }
  | { type: 'option'; option: PivotOption }
  | { type: 'fieldList' }
  | { type: 'swapAxes' }
  | { type: 'reset'; state: PivotState };

export function pivotReducer(state: PivotState, action: PivotAction): PivotState {
  switch (action.type) {
    case 'move': {
      const { id, area } = action;
      const from = AREAS.find((name) => state.areas[name].includes(id));
      const areas = Object.fromEntries(
        AREAS.map((name) => [name, state.areas[name].filter((item) => item !== id)]),
      ) as Record<PivotArea, string[]>;
      if (area) {
        let index = action.index ?? areas[area].length;
        // The position was measured with the field still in its old place.
        if (from === area && state.areas[area].indexOf(id) < index && action.index !== undefined) {
          index--;
        }
        areas[area] = areas[area].toSpliced(index, 0, id);
      }
      return { ...state, areas };
    }
    case 'sort':
      return { ...state, sort: { ...state.sort, [action.id]: action.dir } };
    case 'summarySort': {
      const { [action.id]: _removed, ...others } = state.summarySort;
      if (!action.sort) return { ...state, summarySort: others };
      return {
        ...state,
        summarySort: { ...others, [action.id]: action.sort },
        // The largest first is what people sort by a summary for.
        sort: { ...state.sort, [action.id]: 'desc' },
      };
    }
    case 'exclude': {
      const { [action.id]: _removed, ...others } = state.excluded;
      return {
        ...state,
        excluded: action.keys.length > 0 ? { ...others, [action.id]: [...action.keys] } : others,
      };
    }
    case 'clearFilter':
      return { ...state, excluded: {} };
    case 'summary':
      return { ...state, summaries: { ...state.summaries, [action.id]: action.summary } };
    case 'display':
      return { ...state, displays: { ...state.displays, [action.id]: action.display } };
    case 'toggleNode': {
      const isCollapsed = state.collapsed.includes(action.id);
      return {
        ...state,
        collapsed: isCollapsed
          ? state.collapsed.filter((id) => id !== action.id)
          : [...state.collapsed, action.id],
      };
    }
    case 'collapse':
      return { ...state, collapsed: [...new Set([...state.collapsed, ...action.ids])] };
    case 'expand': {
      if (action.ids === null) return { ...state, collapsed: [] };
      const ids = new Set(action.ids);
      return { ...state, collapsed: state.collapsed.filter((id) => !ids.has(id)) };
    }
    case 'widths':
      return { ...state, widths: { ...state.widths, ...action.widths } };
    case 'option':
      return {
        ...state,
        options: { ...state.options, [action.option]: !state.options[action.option] },
      };
    case 'fieldList':
      return { ...state, showFieldList: !state.showFieldList };
    case 'swapAxes':
      return {
        ...state,
        areas: { ...state.areas, row: state.areas.column, column: state.areas.row },
        // These point at nodes of the other axis, which has just changed places.
        summarySort: {},
      };
    case 'reset':
      return action.state;
  }
}

export function createState<T>(
  fields: readonly ResolvedField<T>[],
  showFieldList: boolean,
): PivotState {
  const inArea = (area: PivotArea) =>
    fields.filter((field) => field.area === area).map((field) => field.id);
  return {
    areas: {
      filter: inArea('filter'),
      column: inArea('column'),
      row: inArea('row'),
      data: inArea('data'),
    },
    sort: {},
    summarySort: {},
    excluded: {},
    summaries: {},
    displays: {},
    collapsed: [],
    widths: {},
    options: { rowTotals: true, columnTotals: true, rowGrandTotal: true, columnGrandTotal: true },
    showFieldList,
  };
}

/** The saved layout, without fields that the code no longer defines. */
export function restoreState<T>(
  initial: PivotState,
  fields: readonly ResolvedField<T>[],
  storageKey: string | undefined,
): PivotState {
  if (!storageKey) return initial;
  try {
    const stored = JSON.parse(
      localStorage.getItem(storageKey) ?? 'null',
    ) as Partial<PivotState> | null;
    if (!stored) return initial;
    const known = new Set(fields.map((field) => field.id));
    const merged = { ...initial, ...stored, options: { ...initial.options, ...stored.options } };
    return {
      ...merged,
      areas: Object.fromEntries(
        AREAS.map((area) => [area, (merged.areas[area] ?? []).filter((id) => known.has(id))]),
      ) as Record<PivotArea, string[]>,
    };
  } catch {
    return initial;
  }
}

export function storeState(storageKey: string, state: PivotState): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    // Storage is a convenience: the grid keeps working without it.
  }
}
