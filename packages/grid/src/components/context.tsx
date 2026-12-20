import type { Formatter, RowKey, Translate } from '@nasaq/core';
import {
  createContext,
  type Dispatch,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  useContext,
} from 'react';
import type { gridMessages } from '../messages';
import type { LayoutColumn, ResolvedColumn } from '../model/columns';
import type { DisplayText } from '../model/display';
import type { GridAction } from '../model/state';
import type { GridState } from '../types';
import type { ColumnDrag } from './column-drag';

export type GridTranslate = Translate<keyof (typeof gridMessages)['en'] & string>;

/** Stable for the grid's lifetime, so memoized rows never re-render because of it. */
export interface GridApi<T> {
  dispatch: Dispatch<GridAction>;
  toggleRow(key: RowKey, index: number, range: boolean): void;
  toggleGroup(id: string): void;
  toggleDetail(id: string): void;
  clickCell(row: T, columnId: string): void;
  /** `columnId` is the cell that was double-clicked. */
  openRow(row: T, columnId?: string): void;
  /** Leaves edit mode. `refocus` returns the keyboard to the cell. */
  stopEdit(refocus: boolean): void;
  save(original: T | null, draft: Record<string, unknown>, refocus: boolean): Promise<void>;
  /** The row being edited registers how to finish before another one starts. */
  setEditGuard(guard: (() => Promise<boolean>) | null): void;
  openRowMenu(event: MouseEvent | KeyboardEvent, row: T): void;
  startRowDrag(event: PointerEvent<HTMLElement>, row: T, id: string): void;
}

export interface GridContextValue<T> {
  api: GridApi<T>;
  t: GridTranslate;
  format: Formatter;
  text: DisplayText;
  state: GridState;
  columns: ResolvedColumn<T>[];
  layout: LayoutColumn<T>[];
  viewport: number;
  columnDrag: ColumnDrag;
  canMultiSort: boolean;
}

// biome-ignore lint/suspicious/noExplicitAny: React contexts cannot be generic
const GridContext = createContext<GridContextValue<any> | null>(null);

export function GridContextProvider<T>({
  value,
  children,
}: {
  value: GridContextValue<T>;
  children: ReactNode;
}) {
  return <GridContext value={value}>{children}</GridContext>;
}

export function useGridContext<T>(): GridContextValue<T> {
  const value = useContext(GridContext);
  if (!value) throw new Error('Grid parts must be rendered inside <DataGrid>.');
  return value as GridContextValue<T>;
}
