import type {
  DataSource,
  FilterExpression,
  FilterOperator,
  FormatName,
  Formatter,
  RowKey,
  SortDescriptor,
  SummaryType,
  ValueType,
} from '@nasaq/core';
import type {
  ControlProps,
  MenuEntry,
  OptionValue,
  Rule,
  SelectOption,
  SelectOptions,
} from '@nasaq/ui';
import type { ReactNode, Ref } from 'react';

/** Autocompletes the row's own fields and still allows paths such as `customer.name`. */
export type FieldPath<T> = (keyof T & string) | (string & {});

export type PinSide = 'start' | 'end';

export interface CellContext<T> {
  value: unknown;
  row: T;
  /** The text the grid would have shown. */
  text: string;
}

export interface GridColumn<T> {
  field: FieldPath<T>;
  /** Needed only when two columns read the same field. */
  id?: string;
  title: string;
  type?: ValueType;
  /** Pixels. Columns without a width share the remaining space. */
  width?: number;
  minWidth?: number;
  align?: 'start' | 'center' | 'end';
  pinned?: PinSide;
  hidden?: boolean;
  format?: FormatName | ((value: unknown, row: T, format: Formatter) => string);
  /** Custom content. Export, search and grouping keep using the value. */
  render?(context: CellContext<T>): ReactNode;
  /** Turns stored codes into labels, with a list filter and a select editor. */
  options?: readonly SelectOption<OptionValue>[];
  /** Shown for the whole result in the footer and per group. */
  summary?: SummaryType;
  /**
   * Takes the summary from another field, when some rows are listed but must not be
   * counted: a total that leaves out cancelled documents, for example.
   */
  summaryField?: string;

  sortable?: boolean;
  filterable?: boolean;
  /**
   * The only comparisons offered, the first by default. Set it when the server supports
   * fewer than the grid, so that nobody can ask for something that would be ignored.
   */
  filterOperators?: readonly FilterOperator[];
  /** Choices for filtering, when they differ from `options` or live on the server. */
  filterOptions?: SelectOptions<OptionValue>;
  searchable?: boolean;
  groupable?: boolean;
  hideable?: boolean;

  /** Defaults to true when the grid allows editing. A function decides for each row. */
  editable?: boolean | ((row: T) => boolean);
  // biome-ignore lint/suspicious/noExplicitAny: a column's value type is only known to its author
  rules?: readonly Rule<any>[];
  /** Replaces the editor chosen from `type` and `options`. */
  // biome-ignore lint/suspicious/noExplicitAny: same as above
  editor?(control: ControlProps<any>): ReactNode;
}

export interface ColumnFilter {
  op: FilterOperator;
  value?: unknown;
}

/** Everything a person can change. Plain data, so it can be stored and restored. */
export interface GridState {
  sort: SortDescriptor[];
  groups: SortDescriptor[];
  filters: Record<string, ColumnFilter>;
  /** Built in the filter editor when it does not fit one condition per column. */
  criteria: FilterExpression | null;
  /** Unchecking the filter panel suspends filters without losing them. */
  filterEnabled: boolean;
  search: string;
  /** Overrides of each column's own `summary`; null removes it. */
  summaries: Record<string, SummaryType | null>;
  showGroupPanel: boolean;
  showFilterRow: boolean;
  showFindPanel: boolean;
  order: string[];
  hidden: string[];
  widths: Record<string, number>;
  pinned: Record<string, PinSide | null>;
  page: number;
  pageSize: number;
}

export interface EditingOptions<T> {
  /**
   * `cell` edits in place and saves when the row is left, like a spreadsheet.
   * `popup` opens a form, better for many or long fields.
   */
  mode?: 'cell' | 'popup';
  /**
   * What opens a cell in `cell` mode. With `doubleClick`, a single click is free for
   * `onRowClick`, as where the row also opens in a form beside the grid.
   */
  startOn?: 'click' | 'doubleClick';
  /** Each defaults to whether the data source supports the operation. */
  allowAdd?: boolean;
  allowUpdate?: boolean | ((row: T) => boolean);
  allowDelete?: boolean | ((row: T) => boolean);
  /** What the confirmation says, when deleting can be undone or has consequences. */
  deleteMessage?: string | ((row: T) => string);
  /** Shows "Click here to add a new row" above the data. */
  newItemRow?: boolean;
  /** Starting values for a new row. */
  newRow?(): Partial<T>;
  /** Columns in the popup form. */
  formColumns?: 1 | 2 | 3;
}

export type RowPlace = 'before' | 'after';

/**
 * Lets people change the order of the rows: by dragging the indicator column, or from the
 * row's menu. Offered while the rows are in their own order, so not when they are grouped
 * or sorted otherwise than by `defaultSort`.
 */
export interface ReorderingOptions<T> {
  /** Saves the new place; the grid then reads the rows again. */
  onMove(row: T, target: T, place: RowPlace): void | Promise<void>;
  /** Rows that stay where they are. */
  allowMove?: boolean | ((row: T) => boolean);
  /**
   * The key of the row above it, for rows that are a tree listed branch by branch. A row
   * then moves among the children of its own parent, and its branch goes with it.
   */
  parentOf?(row: T): RowKey | null;
}

export interface DetailView<T> {
  id: string;
  /** The tab's caption; tabs appear when there are several views. */
  title: string;
  /** Usually another `DataGrid` over `createDetailSource(…)`, but anything works. */
  render(row: T): ReactNode;
}

export interface DetailOptions<T> {
  views: readonly DetailView<T>[];
  /** Hides the expand button of rows that have nothing to show. */
  isExpandable?(row: T): boolean;
  /** Expanding a row collapses the previous one. */
  single?: boolean;
  /** Pixels. Shorter content takes only what it needs; longer content scrolls. */
  maxHeight?: number;
}

/** Commands for ribbon buttons and shortcuts, through `ref`. */
export interface DataGridHandle<T> {
  addRow(): void;
  editRow(): void;
  deleteRow(): void;
  refresh(): void;
  exportTo(kind: 'xlsx' | 'csv'): Promise<void>;
  showFilterEditor(): void;
  showColumnChooser(): void;
  clearFilter(): void;
  /** Filters one column from outside the grid; null removes its filter. */
  setFilter(columnId: string, filter: ColumnFilter | null): void;
  toggle(panel: 'groupPanel' | 'filterRow' | 'findPanel'): void;
  expandAll(): void;
  /** Collapses groups and details. */
  collapseAll(): void;
  bestFit(): void;
  getFocusedRow(): T | null;
  /** Every row that matches the current search and filters, in order. */
  loadAllRows(): Promise<T[]>;
}

export interface DataGridProps<T> {
  ref?: Ref<DataGridHandle<T>>;
  source: DataSource<T>;
  columns: readonly GridColumn<T>[];
  /** Names the grid for screen readers. */
  label: string;
  /**
   * Any CSS height; `"100%"` fills a panel, and `"auto"` grows with the rows so that the
   * page scrolls instead. Without it the grid grows up to 640px.
   */
  height?: number | string;
  /** Rows per page. Without it every row is loaded and scrolled virtually. */
  pageSize?: number;
  pageSizes?: readonly number[];
  /** Stretches columns that have no width to fill the grid. Defaults to true. */
  autoWidth?: boolean;
  defaultSort?: SortDescriptor[];
  defaultGroups?: SortDescriptor[];
  defaultFilters?: Record<string, ColumnFilter>;
  /** Where to start, e.g. read from the address. Wins over what `storageKey` remembers. */
  initialState?: Partial<GridState>;
  /** Follows every change of page, sorting, filters and layout. */
  onStateChange?(state: GridState): void;
  /** What is visible to begin with; people can change each one. */
  groupPanel?: boolean;
  findPanel?: boolean;
  filterRow?: boolean;
  /** Extra attributes for the search box, for code that looks it up: a barcode scanner, say. */
  findProps?: Readonly<Record<`data-${string}`, string>>;
  groupable?: boolean;
  /** Adds a check column for selecting several rows. */
  selectable?: boolean;
  selectedKeys?: readonly RowKey[];
  onSelectionChange?(keys: RowKey[]): void;
  /**
   * Moves the focused row from outside, e.g. after Next in a toolbar. People can still
   * move it themselves; only a new value moves it again.
   */
  focusedKey?: RowKey | null | undefined;
  /** Follows the rows that are loaded, in order: the page, or what has scrolled into view. */
  onRowsChange?(rows: T[]): void;
  /** Follows the focused row, e.g. to fill a details panel. */
  onFocusedRowChange?(row: T | null): void;
  /** A click, or Enter, that does not start editing: the usual way to a document. */
  onRowClick?(row: T): void;
  /** Called on Enter or double-click when the row is not editable. */
  onRowOpen?(row: T): void;
  /** Master-detail: what an expanded row shows underneath. */
  detail?: DetailOptions<T>;
  /** The record navigator under the grid. Defaults to true. */
  navigator?: boolean;
  editing?: EditingOptions<T> | boolean;
  /** Moving rows by hand, for lists whose order people decide. */
  reordering?: ReorderingOptions<T>;
  /**
   * Tells kinds of rows apart by a background. The grid mixes a little of this color into
   * its own, so a strong one stays light, and readable in the dark theme too.
   */
  rowColor?(row: T): string | undefined;
  /** Extra entries in each row's context menu. */
  rowMenu?(row: T): MenuEntry[];
  /** Export file name without extension. */
  exportName?: string;
  /** Remembers layout, sorting, grouping and filters in localStorage. */
  storageKey?: string;
  emptyState?: ReactNode;
}
