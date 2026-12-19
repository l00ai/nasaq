import type {
  DataSource,
  FilterExpression,
  SearchDescriptor,
  SortDescriptor,
  SummaryDescriptor,
} from '@nasaq/core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BLOCK_SIZE,
  buildRemoteRows,
  emptyCache,
  hasRoot,
  pathFilter,
  type RemoteCache,
  type RemoteRequest,
  requestKey,
  rootRequest,
} from '../model/remote-rows';
import type { Expansion, GridRowModel } from '../model/rows';

export interface RemoteRowsQuery {
  groups: readonly SortDescriptor[];
  sort: readonly SortDescriptor[];
  summary: readonly SummaryDescriptor[];
  filter?: FilterExpression | undefined;
  search?: SearchDescriptor | undefined;
}

export interface UseRemoteRowsOptions<T> {
  source: DataSource<T>;
  /** False leaves the hook idle, for sources that hand over all their rows. */
  enabled: boolean;
  query: RemoteRowsQuery;
  expansion: Expansion;
  openDetails: ReadonlySet<string>;
}

export interface RemoteRows<T> {
  rows: GridRowModel<T>[];
  isLoading: boolean;
  isFetching: boolean;
  error: Error | null;
  /** Fetches whatever is missing or out of date between two rows. */
  ensure(from: number, to: number): void;
  reload(): void;
}

/** Keeps a list of any length on the server and fetches the parts that come into view. */
export function useRemoteRows<T>(options: UseRemoteRowsOptions<T>): RemoteRows<T> {
  const { source, enabled, query, expansion, openDetails } = options;
  const { groups } = query;
  const isGrouped = groups.length > 0;
  const queryKey = JSON.stringify(query);
  const [version, setVersion] = useState(0);
  const [, setTick] = useState(0);
  const [error, setError] = useState<Error | null>(null);
  const pending = useRef(new Map<string, RemoteCache<T>>());
  const previous = useRef<{
    source: DataSource<T>;
    queryKey: string;
    cache: RemoteCache<T>;
  } | null>(null);
  const current = useRef<RemoteCache<T> | null>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new version means a new cache
  const cache = useMemo(() => {
    const last = previous.current;
    const isSame = last?.source === source && last.queryKey === queryKey;
    return emptyCache<T>(isSame ? last.cache : null);
  }, [source, queryKey, version]);
  useEffect(() => {
    previous.current = { source, queryKey, cache };
    current.current = cache;
  }, [source, queryKey, cache]);

  const reload = useCallback(() => {
    setError(null);
    setVersion((count) => count + 1);
  }, []);
  useEffect(() => (enabled ? source.subscribe(reload) : undefined), [enabled, source, reload]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `query` is compared by content
  const fetchPart = useCallback(
    (request: RemoteRequest) => {
      const key = requestKey(request);
      if (pending.current.get(key) === cache) return;
      pending.current.set(key, cache);
      const { kind, path, block } = request;
      const filter = pathFilter(path, query.filter);
      const scope = {
        ...(query.search ? { search: query.search } : {}),
        ...(filter ? { filter } : {}),
        skip: block * BLOCK_SIZE,
        take: BLOCK_SIZE,
      };
      async function load() {
        const group = groups[path.length];
        if (kind === 'groups' && group) {
          if (!source.loadGroups) throw new Error('A remote source needs `loadGroups`.');
          const options = { ...scope, group, summary: [...query.summary] };
          cache.groups.set(key, await source.loadGroups(options));
          return;
        }
        const result = await source.load({ ...scope, sort: [...query.sort] });
        cache.rows.set(key, result.data);
        if (path.length === 0) cache.count = result.totalCount;
      }
      load()
        .then(
          () => null,
          (reason: unknown) => (reason instanceof Error ? reason : new Error(String(reason))),
        )
        .then((failure) => {
          // An answer to a question nobody asks any more says nothing about this one.
          if (current.current === cache) setError(failure);
        })
        .finally(() => {
          if (pending.current.get(key) === cache) pending.current.delete(key);
          setTick((tick) => tick + 1);
        });
    },
    [cache, source, queryKey],
  );

  // The beginning is needed before anything can be drawn, so nothing has to ask for it.
  useEffect(() => {
    if (enabled) fetchPart(rootRequest(isGrouped));
  }, [enabled, isGrouped, fetchPart]);

  // The previous answer stays on screen until the new one has something to show.
  const isReady = enabled && hasRoot(cache, isGrouped);
  const shown = useRef<GridRowModel<T>[]>([]);
  const loadedParts = cache.groups.size + cache.rows.size;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the cache fills in place
  const rows = useMemo(
    () =>
      isReady ? buildRemoteRows({ source, cache, groups, expansion, openDetails }) : shown.current,
    [isReady, cache, loadedParts, expansion, openDetails, source],
  );
  useEffect(() => {
    shown.current = rows;
  }, [rows]);

  return {
    rows,
    isLoading: enabled && !isReady && rows.length === 0 && !error,
    isFetching: enabled && (!isReady || pending.current.size > 0),
    error: enabled ? error : null,
    reload,
    ensure(from, to) {
      // After a failure, only an explicit retry asks again.
      if (!isReady || error) return;
      const wanted = new Map<string, RemoteRequest>();
      for (const row of rows.slice(from, to)) {
        if (row.kind === 'detail' || !row.request) continue;
        wanted.set(requestKey(row.request), row.request);
      }
      for (const request of wanted.values()) fetchPart(request);
    },
  };
}
