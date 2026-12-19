import { createCustomSource, DataSourceError, type KeySelector } from './source';
import type { DataSource, LoadOptions, LoadResult, RowKey } from './types';

export interface RestSourceOptions<T> {
  /** Collection URL. Rows live at `${url}/${key}`. */
  url: string;
  key: KeySelector<T>;
  /** Called for every request, so a refreshed token is always picked up. */
  headers?(): HeadersInit | Promise<HeadersInit>;
  /** Maps a query to the parameters your API expects. */
  serialize?(options: LoadOptions): URLSearchParams;
  /** Maps your API's response to `{ data, totalCount, summary? }`. */
  parse?(body: unknown): LoadResult<T>;
  updateMethod?: 'PATCH' | 'PUT';
  credentials?: RequestCredentials;
  fetch?: typeof globalThis.fetch;
}

/** `skip`, `take` and `search` are plain; the structured parts travel as JSON. */
export function serializeLoadOptions(options: LoadOptions): URLSearchParams {
  const params = new URLSearchParams();
  if (options.skip !== undefined) params.set('skip', String(options.skip));
  if (options.take !== undefined) params.set('take', String(options.take));
  if (options.search?.text) {
    params.set('search', options.search.text);
    params.set('searchFields', options.search.fields.join(','));
  }
  if (options.sort?.length) params.set('sort', JSON.stringify(options.sort));
  if (options.filter) params.set('filter', JSON.stringify(options.filter));
  if (options.summary?.length) params.set('summary', JSON.stringify(options.summary));
  return params;
}

function defaultParse<T>(body: unknown): LoadResult<T> {
  if (Array.isArray(body)) return { data: body as T[], totalCount: body.length };
  const result = body as LoadResult<T> | null;
  if (!result || !Array.isArray(result.data) || typeof result.totalCount !== 'number') {
    throw new DataSourceError('Unexpected response: expected { data, totalCount }.');
  }
  return result;
}

async function readBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export function createRestSource<T>(options: RestSourceOptions<T>): DataSource<T> {
  const {
    url,
    key,
    headers,
    serialize = serializeLoadOptions,
    parse = defaultParse<T>,
    updateMethod = 'PATCH',
    credentials,
  } = options;

  async function request(target: string, init: RequestInit = {}): Promise<unknown> {
    const send = options.fetch ?? globalThis.fetch;
    const merged = new Headers(await headers?.());
    merged.set('Accept', 'application/json');
    if (init.body) merged.set('Content-Type', 'application/json');
    const response = await send(target, {
      ...init,
      headers: merged,
      ...(credentials ? { credentials } : {}),
    });
    const body = await readBody(response);
    if (!response.ok) {
      const detail = (body as { message?: unknown } | undefined)?.message;
      throw new DataSourceError(
        typeof detail === 'string' ? detail : `Request failed (${response.status})`,
        response.status,
        body,
      );
    }
    return body;
  }

  const rowUrl = (rowKey: RowKey) => `${url}/${encodeURIComponent(rowKey)}`;

  return createCustomSource<T>({
    key,
    async load(loadOptions) {
      const query = serialize(loadOptions).toString();
      const target = query ? `${url}${url.includes('?') ? '&' : '?'}${query}` : url;
      return parse(await request(target, { signal: loadOptions.signal ?? null }));
    },
    insert: (values) =>
      request(url, { method: 'POST', body: JSON.stringify(values) }) as Promise<T>,
    update: (rowKey, changes) =>
      request(rowUrl(rowKey), {
        method: updateMethod,
        body: JSON.stringify(changes),
      }) as Promise<T>,
    async remove(rowKey) {
      await request(rowUrl(rowKey), { method: 'DELETE' });
    },
  });
}
