import type {
  DataSource,
  FilterExpression,
  FormatName,
  SortDirection,
  SummaryType,
  ValueType,
} from '@nasaq/core';
import type { Ref } from 'react';

export type PivotArea = 'filter' | 'column' | 'row' | 'data';

/** How dates are grouped. `quarter` and `month` combine years; `yearMonth` keeps them apart. */
export type PivotInterval = 'year' | 'quarter' | 'month' | 'yearMonth' | 'weekday';

/** What a cell shows: the summary itself, or its share of a grand total. */
export type PivotDisplay = 'value' | 'percentOfRow' | 'percentOfColumn' | 'percentOfTotal';

export interface PivotField<T> {
  field: (keyof T & string) | (string & {});
  /** Needed only when two fields read the same data the same way. */
  id?: string;
  title: string;
  type?: ValueType;
  format?: FormatName;
  /** Turns stored codes into labels. */
  options?: readonly { value: unknown; label: string }[];
  interval?: PivotInterval;
  /** Where the field starts. Without it, the field waits in the field list. */
  area?: PivotArea;
  /** For the data area. Numbers are summed and everything else is counted by default. */
  summary?: SummaryType;
  display?: PivotDisplay;
  sort?: SortDirection;
  width?: number;
}

export interface SummarySort {
  /** The row or column whose values decide the order: a node id from the other axis. */
  by: string;
  data: string;
}

export type PivotOption = 'rowTotals' | 'columnTotals' | 'rowGrandTotal' | 'columnGrandTotal';

/** Everything a person can change. Plain data, so it can be stored and restored. */
export interface PivotState {
  areas: Record<PivotArea, string[]>;
  sort: Record<string, SortDirection>;
  summarySort: Record<string, SummarySort>;
  /** Keys of the values left out, so that values which appear later are included. */
  excluded: Record<string, string[]>;
  summaries: Record<string, SummaryType>;
  displays: Record<string, PivotDisplay>;
  /** Ids of the collapsed nodes of both axes. */
  collapsed: string[];
  widths: Record<string, number>;
  options: Record<PivotOption, boolean>;
  showFieldList: boolean;
}

/** One cell and the records behind it, for drilling down. */
export interface PivotCell<T> {
  /** Labels from the outermost field inwards; empty for a grand total. */
  row: string[];
  column: string[];
  data: string;
  value: number | null;
  records: T[];
}

export interface PivotChartData {
  data: Record<string, string | number>[];
  series: { field: string; label: string }[];
  format: FormatName;
}

/** Commands for ribbon buttons, through `ref`. */
export interface PivotGridHandle {
  refresh(): void;
  exportTo(kind: 'xlsx' | 'csv'): void;
  expandAll(): void;
  collapseAll(): void;
  clearFilter(): void;
  swapAxes(): void;
  toggle(option: PivotOption | 'fieldList'): void;
  bestFit(): void;
  /** Returns to the layout defined by `fields`. */
  reset(): void;
}

export interface PivotGridProps<T> {
  ref?: Ref<PivotGridHandle>;
  source: DataSource<T>;
  fields: readonly PivotField<T>[];
  /** Names the grid for screen readers. */
  label: string;
  /** Limits the records before anything is summarized. */
  filter?: FilterExpression;
  /** Any CSS height; `"100%"` fills a panel. Defaults to 560px. */
  height?: number | string;
  /** Whether the field list is open to begin with. */
  fieldList?: boolean;
  /** Remembers the layout in localStorage. */
  storageKey?: string;
  /** Export file name without extension. */
  exportName?: string;
  /** Double-click or Enter on a cell. */
  onCellOpen?(cell: PivotCell<T>): void;
  /** Follows the outer fields and the first data field, for a chart beside the grid. */
  onChartDataChange?(data: PivotChartData): void;
  onStateChange?(state: PivotState): void;
}
