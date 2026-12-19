import { describe, expect, it, vi } from 'vitest';
import { createArraySource, createDetailSource, createRestSource, DataSourceError } from '..';

interface Item {
  id: number;
  name: string;
}

describe('array source', () => {
  const create = () =>
    createArraySource<Item>([{ id: 1, name: 'a' }], {
      key: 'id',
      createRow: (values) => ({ id: 2, name: '', ...values }),
    });

  it('mutates through copies and notifies subscribers', async () => {
    const source = create();
    const listener = vi.fn();
    const unsubscribe = source.subscribe(listener);
    const before = (await source.load()).data;
    await source.insert?.({ name: 'b' });
    await source.update?.(1, { name: 'z' });
    await source.remove?.(2);
    expect(listener).toHaveBeenCalledTimes(3);
    expect(before).toEqual([{ id: 1, name: 'a' }]);
    expect((await source.load()).data).toEqual([{ id: 1, name: 'z' }]);
    unsubscribe();
    await source.remove?.(1);
    expect(listener).toHaveBeenCalledTimes(3);
  });

  it('rejects unknown and duplicate keys without notifying', async () => {
    const source = create();
    const listener = vi.fn();
    source.subscribe(listener);
    await expect(source.update?.(9, {})).rejects.toThrow('Row not found');
    await expect(source.insert?.({ id: 1 })).rejects.toThrow('Duplicate key');
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('detail source', () => {
  it('limits reads, completes new rows and shares changes both ways', async () => {
    const all = createArraySource(
      [
        { id: 1, owner: 1, name: 'a' },
        { id: 2, owner: 2, name: 'b' },
        { id: 3, owner: 1, name: 'c' },
      ],
      { key: 'id' },
    );
    const mine = createDetailSource(all, { field: 'owner', op: 'eq', value: 1 }, { owner: 1 });
    const listener = vi.fn();
    mine.subscribe(listener);
    const filter = { field: 'name', op: 'neq', value: 'a' } as const;
    expect((await mine.load({ filter })).data.map((row) => row.id)).toEqual([3]);
    await mine.insert?.({ id: 4, name: 'd' });
    expect((await all.load()).data.at(-1)).toEqual({ id: 4, owner: 1, name: 'd' });
    await all.remove?.(1);
    expect(listener).toHaveBeenCalledTimes(2);
    expect((await mine.load()).totalCount).toBe(2);
  });

  it('stays read-only when the original is', () => {
    const {
      insert: _i,
      update: _u,
      remove: _r,
      ...readOnly
    } = createArraySource([{ id: 1 }], {
      key: 'id',
    });
    const detail = createDetailSource(readOnly, { field: 'id', op: 'eq', value: 1 });
    expect([detail.insert, detail.update, detail.remove]).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
  });
});

describe('rest source', () => {
  const respond = (body: unknown, status = 200) =>
    vi.fn(async () => new Response(JSON.stringify(body), { status }));

  it('serializes the query and sends fresh headers', async () => {
    const fetch = respond({ data: [{ id: 1, name: 'a' }], totalCount: 40 });
    const source = createRestSource<Item>({
      url: '/api/items',
      key: 'id',
      fetch,
      headers: () => ({ Authorization: 'Bearer t' }),
    });
    const result = await source.load({ skip: 20, take: 10, sort: [{ field: 'name', dir: 'asc' }] });
    expect(result.totalCount).toBe(40);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    const params = new URL(url, 'http://x').searchParams;
    expect(params.get('skip')).toBe('20');
    expect(JSON.parse(params.get('sort') ?? '')).toEqual([{ field: 'name', dir: 'asc' }]);
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer t');
  });

  it('surfaces the server message and status', async () => {
    const source = createRestSource<Item>({
      url: '/api/items',
      key: 'id',
      fetch: respond({ message: 'الاسم مستخدم' }, 409),
    });
    const error = await source.insert?.({ name: 'a' }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(DataSourceError);
    expect(error).toMatchObject({ message: 'الاسم مستخدم', status: 409 });
  });

  it('encodes keys and accepts empty responses', async () => {
    const fetch = vi.fn(async () => new Response(null, { status: 204 }));
    const source = createRestSource<Item>({ url: '/api/items', key: 'id', fetch });
    await source.remove?.('a/b');
    expect((fetch.mock.calls[0] as unknown as [string])[0]).toBe('/api/items/a%2Fb');
  });
});
