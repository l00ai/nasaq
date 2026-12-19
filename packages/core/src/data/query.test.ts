import { describe, expect, it } from 'vitest';
import {
  compileFilter,
  groupRows,
  normalizeText,
  queryRows,
  sortRows,
  toDate,
  toDateKey,
} from '..';

const rows = [
  { id: 1, name: 'أحمد', city: { name: 'عمّان' }, total: 30, date: '2026-01-05' },
  { id: 2, name: 'فاطمة', city: { name: 'إربد' }, total: 10, date: '2026-03-01' },
  { id: 3, name: 'Zoë', city: { name: 'عمّان' }, total: null, date: '2026-02-10' },
  { id: 4, name: 'item 10', city: { name: 'عمّان' }, total: 20, date: null },
  { id: 5, name: 'item 9', city: { name: 'إربد' }, total: 40, date: '2026-01-05' },
];
const ids = (list: { id: number }[]) => list.map((row) => row.id);

describe('text matching', () => {
  it('ignores hamza, taa marbuta, tashkeel, accents and digit shapes', () => {
    expect(normalizeText('أحمد')).toBe(normalizeText('احمد'));
    expect(normalizeText('فاطمة')).toBe(normalizeText('فاطمه'));
    expect(normalizeText('عمّان')).toBe(normalizeText('عمان'));
    expect(normalizeText('Zoë ١٢')).toBe('zoe 12');
  });

  it('searches nested fields, requiring every word', () => {
    const search = { text: 'عمان احمد', fields: ['name', 'city.name'] };
    expect(ids(queryRows(rows, { search }).data)).toEqual([1]);
  });
});

describe('filters', () => {
  const run = (filter: Parameters<typeof compileFilter>[0]) =>
    ids(rows.filter(compileFilter(filter)));

  it('compares numbers and never matches empty values by order', () => {
    expect(run({ field: 'total', op: 'lt', value: 25, type: 'number' })).toEqual([2, 4]);
    expect(run({ field: 'total', op: 'between', value: [20, null] })).toEqual([1, 4, 5]);
    expect(run({ field: 'total', op: 'isEmpty' })).toEqual([3]);
  });

  it('compares dates by calendar day across representations', () => {
    const value = new Date(2026, 0, 5, 23, 59);
    expect(run({ field: 'date', op: 'eq', value, type: 'date' })).toEqual([1, 5]);
    expect(run({ field: 'date', op: 'gte', value: '2026-02-10', type: 'date' })).toEqual([2, 3]);
  });

  it('nests and/or', () => {
    expect(
      run({
        logic: 'and',
        filters: [
          { field: 'city.name', op: 'eq', value: 'عمان' },
          {
            logic: 'or',
            filters: [
              { field: 'total', op: 'gt', value: 25 },
              { field: 'name', op: 'contains', value: 'zoe' },
            ],
          },
        ],
      }),
    ).toEqual([1, 3]);
  });
});

describe('sort, summary and paging', () => {
  it('sorts numerically inside text and keeps empty values last both ways', () => {
    expect(ids(sortRows(rows.slice(3), [{ field: 'name', dir: 'asc' }]))).toEqual([5, 4]);
    expect(ids(sortRows(rows, [{ field: 'total', dir: 'asc' }])).at(-1)).toBe(3);
    expect(ids(sortRows(rows, [{ field: 'total', dir: 'desc' }])).at(-1)).toBe(3);
  });

  it('summarizes every match, not just the page', () => {
    const result = queryRows(rows, {
      take: 2,
      summary: [
        { field: 'total', type: 'sum' },
        { field: 'total', type: 'avg' },
      ],
    });
    expect(result.data).toHaveLength(2);
    expect(result.totalCount).toBe(5);
    expect(result.summary).toEqual({ 'sum:total': 100, 'avg:total': 25 });
  });

  it('reports unknown rather than zero for the average of nothing', () => {
    expect(queryRows([], { summary: [{ field: 'x', type: 'avg' }] }).summary).toEqual({
      'avg:x': null,
    });
  });
});

describe('grouping', () => {
  it('nests groups with their own summaries and unique ids', () => {
    const groups = groupRows(rows, {
      groups: [
        { field: 'city.name', dir: 'asc' },
        { field: 'date', dir: 'asc' },
      ],
      summary: [{ field: 'total', type: 'sum' }],
    });
    expect(groups.map((g) => [g.value, g.count, g.summary['sum:total']])).toEqual([
      ['إربد', 2, 50],
      ['عمّان', 3, 50],
    ]);
    const nested = groups.flatMap((g) => g.groups ?? []);
    expect(new Set(nested.map((g) => g.id)).size).toBe(nested.length);
  });
});

describe('dates', () => {
  it('reads date-only strings as local days and rejects impossible ones', () => {
    expect(toDateKey('2026-01-05')).toBe('2026-01-05');
    expect(toDate('2026-02-31')).toBeNull();
    expect(toDate('nonsense')).toBeNull();
  });
});
