import type { DataSource, LoadOptions, LoadResult } from '@nasaq/core';
import { useCallback, useEffect, useState } from 'react';
import { useLatest } from './use-latest';

export interface LoadState<T> {
  data: T[];
  totalCount: number;
  summary: LoadResult<T>['summary'];
  /** First load, nothing to show yet. */
  isLoading: boolean;
  /** Any load in flight; previous rows stay visible meanwhile. */
  isFetching: boolean;
  error: Error | null;
  reload(): void;
}

interface Snapshot<T> {
  result: LoadResult<T> | null;
  error: Error | null;
  isFetching: boolean;
}

/**
 * Loads from a source and reloads when the query changes or the source is mutated.
 * Superseded requests are aborted, so a slow old response can never replace a newer one.
 */
export function useLoad<T>(source: DataSource<T>, options: LoadOptions = {}): LoadState<T> {
  const [snapshot, setSnapshot] = useState<Snapshot<T>>({
    result: null,
    error: null,
    isFetching: true,
  });
  const [version, setVersion] = useState(0);
  const latestOptions = useLatest(options);
  const queryKey = JSON.stringify(options);
  const reload = useCallback(() => setVersion((current) => current + 1), []);

  useEffect(() => source.subscribe(reload), [source, reload]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: queryKey and version are the triggers
  useEffect(() => {
    const controller = new AbortController();
    setSnapshot((previous) => ({ ...previous, isFetching: true }));
    source.load({ ...latestOptions.current, signal: controller.signal }).then(
      (result) => {
        if (!controller.signal.aborted) setSnapshot({ result, error: null, isFetching: false });
      },
      (reason: unknown) => {
        if (controller.signal.aborted) return;
        const error = reason instanceof Error ? reason : new Error(String(reason));
        setSnapshot((previous) => ({ ...previous, error, isFetching: false }));
      },
    );
    return () => controller.abort();
  }, [source, queryKey, version, latestOptions]);

  const { result, error, isFetching } = snapshot;
  return {
    data: result?.data ?? [],
    totalCount: result?.totalCount ?? 0,
    summary: result?.summary,
    isLoading: isFetching && result === null,
    isFetching,
    error,
    reload,
  };
}
