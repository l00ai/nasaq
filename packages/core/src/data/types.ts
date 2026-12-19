export type SortDirection = 'asc' | 'desc';
export type ValueType = 'string' | 'number' | 'date' | 'boolean';
export type RowKey = string | number;

export interface SortDescriptor {
  field: string;
  dir: SortDirection;
}

export type FilterOperator =
  | 'eq'
  | 'neq'
  | 'contains'
  | 'notContains'
  | 'startsWith'
  | 'endsWith'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'between'
  | 'in'
  | 'isEmpty'
  | 'isNotEmpty';

export interface FilterCondition {
  field: string;
  op: FilterOperator;
  /** `between` takes `[from, to]` (either side may be null); `in` takes an array. */
  value?: unknown;
  /** `date` compares whole calendar days instead of instants. */
  type?: ValueType;
  /** Compares text as it is stored, without folding case, accents or hamza forms. */
  exact?: boolean;
}

export interface FilterGroup {
  logic: 'and' | 'or';
  filters: FilterExpression[];
}

export type FilterExpression = FilterCondition | FilterGroup;

export type SummaryType = 'sum' | 'avg' | 'min' | 'max' | 'count';

export interface SummaryDescriptor {
  field: string;
  type: SummaryType;
}

/** Keyed by `summaryKey()`, e.g. `sum:total`. */
export type SummaryValues = Record<string, number | null>;

export interface SearchDescriptor {
  text: string;
  fields: string[];
}

export interface LoadOptions {
  skip?: number;
  /** Omitted means "every matching row". */
  take?: number;
  sort?: SortDescriptor[];
  filter?: FilterExpression;
  search?: SearchDescriptor;
  summary?: SummaryDescriptor[];
  signal?: AbortSignal;
}

export interface LoadResult<T> {
  data: T[];
  /** Matching rows before paging. */
  totalCount: number;
  summary?: SummaryValues;
}

/** Asks for the distinct values of one field, as group headings or as a list of choices. */
export interface GroupLoadOptions
  extends Pick<LoadOptions, 'filter' | 'search' | 'summary' | 'signal'> {
  group: SortDescriptor;
  skip?: number;
  take?: number;
}

export interface GroupSummary {
  /** Null stands for "no value"; dates are whole days as `YYYY-MM-DD`. */
  value: string | number | boolean | null;
  count: number;
  summary: SummaryValues;
}

export interface GroupLoadResult {
  groups: GroupSummary[];
  /** Number of distinct values before paging. */
  totalCount: number;
}

/** What a server allows for one field. */
export interface FieldCapabilities {
  type: ValueType | 'json';
  sortable: boolean;
  groupable: boolean;
  searchable: boolean;
  /** Empty when the field cannot be filtered. */
  operators: readonly FilterOperator[];
}

/** What a backend cannot do. Components hide what would otherwise be silently ignored. */
export interface SourceCapabilities {
  /**
   * The source computes groups, totals and values itself, over any number of rows.
   * Components then ask for what is on screen instead of loading everything.
   */
  remote?: boolean;
  /** Sorting by several fields at once. Defaults to true. */
  multiSort?: boolean;
  /** Nested and/or filters, beyond one condition for each field. Defaults to true. */
  compoundFilter?: boolean;
}

/**
 * The only contract between components and data. A component never knows whether rows come
 * from memory, REST, GraphQL or anything else.
 */
export interface DataSource<T> {
  readonly capabilities?: SourceCapabilities;
  keyOf(row: T): RowKey;
  load(options?: LoadOptions): Promise<LoadResult<T>>;
  loadGroups?(options: GroupLoadOptions): Promise<GroupLoadResult>;
  /** Lets components offer exactly what the server supports, without repeating it. */
  describe?(): Promise<Record<string, FieldCapabilities>>;
  insert?(values: Partial<T>): Promise<T>;
  update?(key: RowKey, changes: Partial<T>): Promise<T>;
  remove?(key: RowKey): Promise<void>;
  /** Called after each successful mutation. Returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
}
