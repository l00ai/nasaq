import type { FieldCapabilities, ValueType } from '@nasaq/core';
import type { GridColumn, GridState, PinSide } from '../types';

export interface ResolvedColumn<T> extends GridColumn<T> {
  id: string;
  type: ValueType;
  align: 'start' | 'center' | 'end';
}

export interface LayoutColumn<T> {
  id: string;
  /** `indicator` marks the focused row; `indent` is the space groups take. */
  kind: 'indicator' | 'indent' | 'expand' | 'select' | 'data';
  /** Present when `kind` is `data`. */
  column?: ResolvedColumn<T>;
  width: number;
  pin?: { side: PinSide; offset: number; edge: boolean };
}

export const MIN_COLUMN_WIDTH = 40;
export const INDICATOR_WIDTH = 24;
export const INDENT_WIDTH = 22;
const FLEXIBLE_WIDTH = 150;
const EXPAND_WIDTH = 26;
const SELECT_WIDTH = 36;
/** Below this, pinned columns would leave no room for the rest. */
const PINNING_MIN_VIEWPORT = 560;

/** `server` narrows each column to what its field supports there. */
export function resolveColumns<T>(
  columns: readonly GridColumn<T>[],
  server: Record<string, FieldCapabilities> | null = null,
): ResolvedColumn<T>[] {
  return columns.map((column) => {
    const known = server && Object.hasOwn(server, column.field) ? server[column.field] : undefined;
    const serverType = known?.type === 'json' ? undefined : known?.type;
    const type = column.type ?? serverType ?? 'string';
    const resolved = {
      ...column,
      id: column.id ?? column.field,
      type,
      align: column.align ?? (type === 'number' ? 'end' : type === 'boolean' ? 'center' : 'start'),
    };
    if (!server) return resolved;
    // Ticking values needs a list: the server's own, or the one the column brings along.
    const hasList = known?.groupable || Array.isArray(column.filterOptions ?? column.options);
    const operators = (column.filterOperators ?? known?.operators ?? []).filter(
      (operator) => known?.operators.includes(operator) && (operator !== 'in' || hasList),
    );
    return {
      ...resolved,
      sortable: column.sortable !== false && known?.sortable === true,
      groupable: column.groupable !== false && known?.groupable === true,
      searchable: column.searchable !== false && known?.searchable === true,
      filterable: column.filterable !== false && operators.length > 0,
      // Only where the server offers less than the grid would.
      ...(column.filterOperators || !coversAll(operators, resolved)
        ? { filterOperators: operators }
        : {}),
    };
  });
}

const FULL: Record<ValueType, number> = { string: 9, number: 10, date: 10, boolean: 1 };
const coversAll = (operators: readonly unknown[], column: { type: ValueType }) =>
  operators.length >= FULL[column.type];

/** Saved order first; columns added to the code since then keep their natural place. */
export function orderColumns<T extends { id: string }>(
  columns: readonly T[],
  order: readonly string[],
): T[] {
  if (order.length === 0) return columns.slice();
  const byId = new Map(columns.map((column) => [column.id, column]));
  const result = order.flatMap((id) => byId.get(id) ?? []);
  const placed = new Set(result.map((column) => column.id));
  columns.forEach((column, index) => {
    if (!placed.has(column.id)) result.splice(Math.min(index, result.length), 0, column);
  });
  return result;
}

export interface LayoutOptions {
  viewport: number;
  selectable: boolean;
  expandable: boolean;
  autoWidth: boolean;
}

export function layoutColumns<T>(
  columns: readonly ResolvedColumn<T>[],
  state: Pick<GridState, 'order' | 'hidden' | 'widths' | 'pinned' | 'groups'>,
  { viewport, selectable, expandable, autoWidth }: LayoutOptions,
): LayoutColumn<T>[] {
  const canPin = viewport === 0 || viewport >= PINNING_MIN_VIEWPORT;
  const grouped = new Set(state.groups.map((group) => group.field));
  const pinOf = (column: ResolvedColumn<T>): PinSide | null => {
    if (!canPin) return null;
    const saved = state.pinned[column.id];
    return saved === undefined ? (column.pinned ?? null) : saved;
  };

  const visible = orderColumns(columns, state.order).filter(
    (column) => !state.hidden.includes(column.id) && !grouped.has(column.id),
  );
  const start = visible.filter((column) => pinOf(column) === 'start');
  const middle = visible.filter((column) => pinOf(column) === null);
  const end = visible.filter((column) => pinOf(column) === 'end');

  const widthOf = (column: ResolvedColumn<T>) =>
    Math.max(
      state.widths[column.id] ?? column.width ?? Math.max(FLEXIBLE_WIDTH, column.minWidth ?? 0),
      column.minWidth ?? MIN_COLUMN_WIDTH,
    );
  const data = [...start, ...middle, ...end].map((column) => ({ column, width: widthOf(column) }));
  const leading: LayoutColumn<T>[] = [
    { id: '$indicator', kind: 'indicator', width: INDICATOR_WIDTH },
  ];
  if (grouped.size > 0) {
    leading.push({ id: '$indent', kind: 'indent', width: grouped.size * INDENT_WIDTH });
  }
  if (expandable) leading.push({ id: '$expand', kind: 'expand', width: EXPAND_WIDTH });
  if (selectable) leading.push({ id: '$select', kind: 'select', width: SELECT_WIDTH });
  const used = [...leading, ...data].reduce((sum, item) => sum + item.width, 0);

  // Leftover space goes to columns nobody gave a width; failing that, to the last one.
  const spare = viewport - used;
  if (autoWidth && spare > 0 && data.length > 0) {
    const flexible = data.filter(
      ({ column }) => state.widths[column.id] === undefined && column.width === undefined,
    );
    const receivers = flexible.length > 0 ? flexible : data.slice(-1);
    const share = Math.floor(spare / receivers.length);
    receivers.forEach((item, index) => {
      item.width += index === 0 ? spare - share * (receivers.length - 1) : share;
    });
  }

  const layout: LayoutColumn<T>[] = [
    ...leading,
    ...data.map(({ column, width }) => ({ id: column.id, kind: 'data' as const, column, width })),
  ];
  const startCount = start.length + leading.length;
  let offset = 0;
  for (let i = 0; i < startCount; i++) {
    const item = layout[i] as LayoutColumn<T>;
    item.pin = { side: 'start', offset, edge: i === startCount - 1 };
    offset += item.width;
  }
  offset = 0;
  for (let i = 0; i < end.length; i++) {
    const item = layout[layout.length - 1 - i] as LayoutColumn<T>;
    item.pin = { side: 'end', offset, edge: i === end.length - 1 };
    offset += item.width;
  }
  return layout;
}
