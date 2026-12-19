import { combineFilters } from './filter';
import { queryRows } from './query';
import type {
  DataSource,
  FieldCapabilities,
  FilterExpression,
  GroupLoadOptions,
  GroupLoadResult,
  LoadOptions,
  LoadResult,
  RowKey,
  SourceCapabilities,
} from './types';
import { getValue } from './value';

export type KeySelector<T> = (keyof T & string) | ((row: T) => RowKey);

export class DataSourceError extends Error {
  override readonly name = 'DataSourceError';
  constructor(
    message: string,
    readonly status?: number,
    readonly body?: unknown,
  ) {
    super(message);
  }
}

function keyReader<T>(key: KeySelector<T>): (row: T) => RowKey {
  return typeof key === 'function' ? key : (row) => getValue(row, key) as RowKey;
}

export interface CustomSourceOptions<T> {
  key: KeySelector<T>;
  capabilities?: SourceCapabilities;
  load(options: LoadOptions): Promise<LoadResult<T>>;
  loadGroups?(options: GroupLoadOptions): Promise<GroupLoadResult>;
  describe?(): Promise<Record<string, FieldCapabilities>>;
  insert?(values: Partial<T>): Promise<T>;
  update?(key: RowKey, changes: Partial<T>): Promise<T>;
  remove?(key: RowKey): Promise<void>;
  /** Passes on news of changes made elsewhere: another screen, a socket, a cache. */
  subscribe?(listener: () => void): () => void;
}

/** Adapts any backend: GraphQL, Firebase, an SDK. The other sources are built on this one. */
export function createCustomSource<T>(options: CustomSourceOptions<T>): DataSource<T> {
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const listener of [...listeners]) listener();
  };
  const { insert, update, remove, loadGroups, describe } = options;

  return {
    ...(loadGroups ? { loadGroups } : {}),
    ...(describe ? { describe } : {}),
    ...(options.capabilities ? { capabilities: options.capabilities } : {}),
    keyOf: keyReader(options.key),
    load: (loadOptions = {}) => options.load(loadOptions),
    subscribe(listener) {
      listeners.add(listener);
      const stop = options.subscribe?.(listener);
      return () => {
        listeners.delete(listener);
        stop?.();
      };
    },
    ...(insert && {
      async insert(values: Partial<T>) {
        const row = await insert(values);
        notify();
        return row;
      },
    }),
    ...(update && {
      async update(key: RowKey, changes: Partial<T>) {
        const row = await update(key, changes);
        notify();
        return row;
      },
    }),
    ...(remove && {
      async remove(key: RowKey) {
        await remove(key);
        notify();
      },
    }),
  };
}

export interface ArraySourceOptions<T> {
  key: KeySelector<T>;
  /** Completes a new row, typically by giving it a key. */
  createRow?(values: Partial<T>): T;
}

/** In-memory rows. The given array is copied, never mutated. */
export function createArraySource<T>(
  initial: readonly T[],
  { key, createRow = (values) => values as T }: ArraySourceOptions<T>,
): DataSource<T> {
  let rows = initial.slice();
  const keyOf = keyReader(key);
  const indexOf = (target: RowKey) => {
    const index = rows.findIndex((row) => keyOf(row) === target);
    if (index < 0) throw new DataSourceError(`Row not found: ${target}`, 404);
    return index;
  };

  return createCustomSource<T>({
    key,
    load: async (options) => queryRows(rows, options),
    async insert(values) {
      const row = createRow(values);
      const rowKey = keyOf(row);
      if (rowKey === undefined || rowKey === null) {
        throw new DataSourceError('A new row needs a key: pass `createRow`.');
      }
      if (rows.some((existing) => keyOf(existing) === rowKey)) {
        throw new DataSourceError(`Duplicate key: ${rowKey}`, 409);
      }
      rows = [...rows, row];
      return row;
    },
    async update(target, changes) {
      const index = indexOf(target);
      const row = { ...rows[index], ...changes } as T;
      rows = rows.with(index, row);
      return row;
    },
    async remove(target) {
      rows = rows.toSpliced(indexOf(target), 1);
    },
  });
}

/**
 * The part of a source that belongs to one master row: its rows always match `filter`, and
 * new ones start with `defaults`, usually the foreign key. Changes made here reach everyone
 * else who reads the original source.
 */
export function createDetailSource<T>(
  source: DataSource<T>,
  filter: FilterExpression,
  defaults: Partial<T> = {},
): DataSource<T> {
  const { insert, update, remove, loadGroups, describe } = source;
  return {
    ...(describe && { describe: () => describe.call(source) }),
    ...(loadGroups && {
      loadGroups: (options: GroupLoadOptions) =>
        loadGroups.call(source, {
          ...options,
          filter: combineFilters(filter, options.filter) as FilterExpression,
        }),
    }),
    ...(source.capabilities ? { capabilities: source.capabilities } : {}),
    keyOf: (row) => source.keyOf(row),
    subscribe: (listener) => source.subscribe(listener),
    load: (options = {}) =>
      source.load({
        ...options,
        filter: combineFilters(filter, options.filter) as FilterExpression,
      }),
    ...(insert && {
      insert: (values: Partial<T>) => insert.call(source, { ...defaults, ...values }),
    }),
    ...(update && {
      update: (key: RowKey, changes: Partial<T>) => update.call(source, key, changes),
    }),
    ...(remove && { remove: (key: RowKey) => remove.call(source, key) }),
  };
}
