import { createCustomSource, DataSourceError, type KeySelector } from './source';
import type {
  DataSource,
  FieldCapabilities,
  GroupLoadOptions,
  GroupLoadResult,
  LoadOptions,
  LoadResult,
  RowKey,
} from './types';

/** What travels to a `@nasaq/server` endpoint. Plain JSON. */
export type DataRequest =
  | ({ op: 'load' } & Omit<LoadOptions, 'signal'>)
  | ({ op: 'groups' } & Omit<GroupLoadOptions, 'signal'>)
  | { op: 'describe' };

export interface RemoteSourceOptions<T> {
  key: KeySelector<T>;
  /** Carries a request to the server: a tRPC call, `httpSender(url)`, anything. */
  send(request: DataRequest, signal?: AbortSignal): Promise<unknown>;
  insert?(values: Partial<T>): Promise<T>;
  update?(key: RowKey, changes: Partial<T>): Promise<T>;
  remove?(key: RowKey): Promise<void>;
  /** Passes on news of changes made elsewhere: another screen, a socket, a cache. */
  subscribe?(listener: () => void): () => void;
  /** Rows per request when everything is needed, as for an export. */
  chunkSize?: number;
}

const CHUNK_SIZE = 500;
const PARALLEL_CHUNKS = 4;

/** A source whose server does the work, so every grid feature holds at any size. */
export function createRemoteSource<T>(options: RemoteSourceOptions<T>): DataSource<T> {
  const { key, send, insert, update, remove, subscribe, chunkSize = CHUNK_SIZE } = options;
  let description: Promise<Record<string, FieldCapabilities>> | null = null;

  const request = (query: Omit<LoadOptions, 'signal'>, signal: AbortSignal | undefined) =>
    send({ op: 'load', ...query }, signal) as Promise<LoadResult<T>>;

  return createCustomSource<T>({
    key,
    capabilities: { remote: true },
    async load({ signal, ...query }) {
      if (query.take !== undefined) return request(query, signal);
      const start = query.skip ?? 0;
      const first = await request({ ...query, skip: start, take: chunkSize }, signal);
      const data = [...first.data];
      const { summary: _summary, ...rest } = query;
      for (let skip = start + chunkSize; skip < first.totalCount; ) {
        const batch: Promise<LoadResult<T>>[] = [];
        for (; batch.length < PARALLEL_CHUNKS && skip < first.totalCount; skip += chunkSize) {
          batch.push(request({ ...rest, skip, take: chunkSize }, signal));
        }
        for (const chunk of await Promise.all(batch)) data.push(...chunk.data);
      }
      return { ...first, data };
    },
    loadGroups: ({ signal, ...query }) =>
      send({ op: 'groups', ...query }, signal) as Promise<GroupLoadResult>,
    describe() {
      description ??= (
        send({ op: 'describe' }) as Promise<Record<string, FieldCapabilities>>
      ).catch((error: unknown) => {
        // A failed attempt must not be remembered as the answer.
        description = null;
        throw error;
      });
      return description;
    },
    ...(insert ? { insert } : {}),
    ...(update ? { update } : {}),
    ...(remove ? { remove } : {}),
    ...(subscribe ? { subscribe } : {}),
  });
}

export interface HttpSenderOptions {
  url: string;
  /** Called for every request, so a refreshed token is always picked up. */
  headers?(): HeadersInit | Promise<HeadersInit>;
  credentials?: RequestCredentials;
  fetch?: typeof globalThis.fetch;
}

/** Sends requests as JSON to one POST endpoint. */
export function httpSender(options: HttpSenderOptions): RemoteSourceOptions<unknown>['send'] {
  return async (request, signal) => {
    const headers = new Headers(await options.headers?.());
    headers.set('Content-Type', 'application/json');
    const response = await (options.fetch ?? globalThis.fetch)(options.url, {
      method: 'POST',
      headers,
      body: JSON.stringify(request),
      signal: signal ?? null,
      ...(options.credentials ? { credentials: options.credentials } : {}),
    });
    const body: unknown = await response.json().catch(() => undefined);
    if (response.ok) return body;
    const message = (body as { message?: unknown } | undefined)?.message;
    throw new DataSourceError(
      typeof message === 'string' ? message : `Request failed (${response.status})`,
      response.status,
      body,
    );
  };
}
