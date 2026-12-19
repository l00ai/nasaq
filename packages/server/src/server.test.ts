import { PGlite } from '@electric-sql/pglite';
import {
  createRemoteSource,
  type FilterCondition,
  type FilterExpression,
  type FilterOperator,
  normalizeText,
  queryGroups,
  queryRows,
  type SortDescriptor,
  type SummaryDescriptor,
  type ValueType,
} from '@nasaq/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHandler, QueryError, type ResourceDefinition, type ResourceHandler, sql } from '.';

/*
 * The browser engine and the database must give the same answers. Thousands of random
 * questions go to both; a grid can then move between them without changing what it shows.
 */

interface Person {
  id: number;
  name: string | null;
  city: string | null;
  amount: number | null;
  active: boolean | null;
  day: string | null;
}

let state = 11;
const random = () => {
  state = (state * 1664525 + 1013904223) % 4294967296;
  return state / 4294967296;
};
const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)] as T;

const names = [
  'أحمد',
  'احمد',
  'إِحْسَان',
  'فاطمة',
  'فاطمه',
  'آلاء',
  'مؤمن',
  'رائد',
  'هدى',
  'هدي',
  'Zoë',
  'zoe',
  'O\'Brien "x" $1 \\ %_',
  'فرع ١٢',
  'فرع 12',
  '  مسافات  ',
  '',
  null,
];
const people: Person[] = Array.from({ length: 300 }, (_, index) => ({
  id: index + 1,
  name: pick(names),
  city: pick(['عمّان', 'إربد', 'الزرقاء', null]),
  amount: pick([0, 1, 2.5, -3, 10, 100.25, null]),
  active: pick([true, false, null]),
  day: pick(['2026-01-01', '2026-02-28', '2026-12-31', '2025-06-15', null]),
}));

const types: Record<keyof Person, ValueType> = {
  id: 'number',
  name: 'string',
  city: 'string',
  amount: 'number',
  active: 'boolean',
  day: 'date',
};
const resource: ResourceDefinition<Person> = {
  from: '"Person" p',
  key: 'id',
  fields: Object.fromEntries(
    Object.entries(types).map(([name, type]) => [name, { sql: `p."${name}"`, type }]),
  ),
};

const db = new PGlite();
const execute = async (text: string, values: unknown[]) =>
  (await db.query<Record<string, unknown>>(text, values)).rows;
let handler: ResourceHandler<Person>;

beforeAll(async () => {
  await db.exec(`
    CREATE TABLE "Person" (id int PRIMARY KEY, name text, city text, amount numeric, active boolean, day date);
    CREATE TABLE "Event" (id int PRIMARY KEY, at timestamp(3), atz timestamptz, branch text);
    INSERT INTO "Event" VALUES
      (1, '2026-08-22T20:59:00', '2026-08-22T20:59:00Z', 'a'),
      (2, '2026-08-22T21:34:00', '2026-08-22T21:34:00Z', 'a'),
      (3, '2026-08-23T20:59:59.999', '2026-08-23T20:59:59.999Z', 'b'),
      (4, '2026-08-23T21:00:00', '2026-08-23T21:00:00Z', 'b');
  `);
  for (const person of people) {
    await db.query('INSERT INTO "Person" VALUES ($1,$2,$3,$4,$5,$6)', [
      person.id,
      person.name,
      person.city,
      person.amount,
      person.active,
      person.day,
    ]);
  }
  handler = createHandler(resource, { execute });
}, 30_000);
afterAll(() => db.close());

const operators: Record<string, FilterOperator[]> = {
  string: [
    'contains',
    'notContains',
    'startsWith',
    'endsWith',
    'eq',
    'neq',
    'in',
    'isEmpty',
    'isNotEmpty',
  ],
  number: ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'between', 'in', 'isEmpty', 'isNotEmpty'],
  boolean: ['eq', 'neq', 'in', 'isEmpty', 'isNotEmpty'],
};
const fields = Object.keys(types) as (keyof Person)[];

function randomCondition(): FilterCondition {
  const field = pick(fields);
  const type = types[field];
  const op = pick(operators[type] ?? (operators.number as FilterOperator[]));
  const sample = () => {
    const value = pick(people)[field];
    if (type === 'string' && op !== 'in' && typeof value === 'string' && random() > 0.5) {
      return value.slice(0, 1 + Math.floor(random() * 3));
    }
    return value;
  };
  const value =
    op === 'between'
      ? [sample(), sample()]
      : op === 'in'
        ? [sample(), sample(), sample()]
        : sample();
  return {
    field,
    op,
    value,
    type,
    ...(random() > 0.8 && type === 'string' ? { exact: true } : {}),
  };
}

function randomFilter(depth = 0): FilterExpression {
  if (depth > 2 || random() > 0.4) return randomCondition();
  return {
    logic: pick(['and', 'or'] as const),
    filters: Array.from({ length: 1 + Math.floor(random() * 3) }, () => randomFilter(depth + 1)),
  };
}

const summary: SummaryDescriptor[] = [
  { field: 'amount', type: 'sum' },
  { field: 'amount', type: 'avg' },
  { field: 'amount', type: 'min' },
  { field: 'amount', type: 'max' },
  { field: 'name', type: 'count' },
];
const rounded = (values: Record<string, number | null>) =>
  Object.fromEntries(
    Object.entries(values).map(([key, value]) => [key, value && Number(value.toFixed(6))]),
  );

describe('agreement with the browser engine', () => {
  it('folds text the same way', async () => {
    const samples = [
      ...names.filter((name) => name !== null),
      'ٱلسَّلام',
      'کتاب یک',
      '۱۲۳',
      'ÉÀ ñ',
      'مـــد',
    ];
    const folding = createHandler(
      { from: '(SELECT 1 AS one) x', key: 'one', fields: { one: { sql: 'one', type: 'number' } } },
      { execute },
    );
    expect(await folding.load({ take: 1 })).toMatchObject({ totalCount: 1 });
    for (const sample of samples) {
      const found = createHandler(
        {
          from: sql`(SELECT 1 AS id, ${sample}::text AS t) x`,
          key: 'id',
          fields: { id: { sql: 'id', type: 'number' }, t: { sql: 't', type: 'string' } },
        },
        { execute },
      );
      const folded = normalizeText(sample);
      if (!folded) continue;
      const { totalCount } = await found.load({
        take: 0,
        filter: { field: 't', op: 'eq', value: folded },
      });
      expect([sample, totalCount]).toEqual([sample, 1]);
    }
  });

  it('answers 1,500 random filters with the same rows and totals', async () => {
    for (let round = 0; round < 1500; round++) {
      const filter = randomFilter();
      const search =
        random() > 0.8
          ? { text: pick(['احمد', 'عمان', 'فرع 12', 'zoe', "o'b"]), fields: ['name', 'city'] }
          : undefined;
      const query = { filter, summary, ...(search ? { search } : {}) };
      const expected = queryRows(people, { ...query, sort: [{ field: 'id', dir: 'asc' }] });
      const actual = await handler.load({
        ...query,
        take: 1000,
        sort: [{ field: 'id', dir: 'asc' }],
      });
      const question = JSON.stringify(query);
      expect([question, actual.data.map((row) => row.id)]).toEqual([
        question,
        expected.data.map((row) => row.id),
      ]);
      expect(actual.totalCount).toBe(expected.totalCount);
      expect(rounded(actual.summary ?? {})).toEqual(rounded(expected.summary ?? {}));
    }
  }, 60_000);

  it('groups every field the same way, nested through filters', async () => {
    for (const field of fields) {
      for (const dir of ['asc', 'desc'] as const) {
        const filter = randomFilter();
        const query = { group: { field, dir }, filter, summary };
        const expected = queryGroups(people, query);
        const actual = await handler.groups({ ...query, take: 1000 });
        const clean = (result: typeof expected) =>
          result.groups
            .map((group) => ({ ...group, summary: rounded(group.summary) }))
            // Languages order letters differently; the set and the numbers must agree.
            .sort((a, b) => (String(a.value) < String(b.value) ? -1 : 1));
        expect(clean(actual)).toEqual(clean(expected));
        expect(actual.totalCount).toBe(expected.totalCount);
      }
    }
  });

  it('opens a group to exactly the rows it counted', async () => {
    const { groups } = await handler.groups({ group: { field: 'name', dir: 'asc' }, take: 1000 });
    for (const { value, count } of groups) {
      const filter: FilterCondition =
        value === null
          ? { field: 'name', op: 'isEmpty' }
          : { field: 'name', op: 'eq', value, exact: true };
      expect([value, (await handler.load({ take: 0, filter })).totalCount]).toEqual([value, count]);
    }
  });

  it('sorts with empty values last, and pages without gaps or repeats', async () => {
    const sorts: SortDescriptor[][] = [
      [{ field: 'amount', dir: 'desc' }],
      [
        { field: 'day', dir: 'asc' },
        { field: 'amount', dir: 'asc' },
      ],
    ];
    for (const sort of sorts) {
      const seen: Person[] = [];
      for (let skip = 0; skip < 300; skip += 37) {
        seen.push(...(await handler.load({ sort, skip, take: 37 })).data);
      }
      expect(new Set(seen.map((row) => row.id)).size).toBe(300);
      const expected = queryRows(people, { sort: [...sort, { field: 'id', dir: 'asc' }] }).data;
      expect(seen).toEqual(expected);
    }
  });
});

describe('days', () => {
  const events = (storage: 'timestamp' | 'timestamptz') =>
    createHandler<{ id: number; at: string }>(
      {
        from: '"Event" e',
        key: 'id',
        fields: {
          id: { sql: 'e.id', type: 'number' },
          at: { sql: storage === 'timestamp' ? 'e.at' : 'e.atz', type: 'date', storage },
        },
      },
      // Amman is three hours ahead, so its day starts at 21:00 UTC.
      { execute, timeZone: 'Asia/Amman' },
    );

  it.each(['timestamp', 'timestamptz'] as const)('are local days for %s', async (storage) => {
    const handler = events(storage);
    const ids = async (filter: FilterCondition) =>
      (await handler.load({ take: 10, filter })).data.map((row) => row.id);
    const day = '2026-08-23';
    expect(await ids({ field: 'at', op: 'eq', value: day })).toEqual([2, 3]);
    expect(await ids({ field: 'at', op: 'neq', value: day })).toEqual([1, 4]);
    expect(await ids({ field: 'at', op: 'gt', value: day })).toEqual([4]);
    expect(await ids({ field: 'at', op: 'lte', value: day })).toEqual([1, 2, 3]);
    expect(await ids({ field: 'at', op: 'between', value: [day, day] })).toEqual([2, 3]);
    const { groups } = await handler.groups({ group: { field: 'at', dir: 'asc' }, take: 10 });
    expect(groups.map(({ value, count }) => [value, count])).toEqual([
      ['2026-08-22', 1],
      ['2026-08-23', 2],
      ['2026-08-24', 1],
    ]);
    expect((await handler.load({ take: 1 })).data[0]?.at).toBe('2026-08-22T20:59:00.000Z');
  });
});

describe('safety', () => {
  const scoped = createHandler(
    {
      from: '"Event" e',
      key: 'id',
      fields: {
        id: { sql: 'e.id', type: 'number' },
        branch: { sql: 'e.branch', type: 'string', internal: true },
        kind: {
          sql: 'e.branch',
          type: 'string',
          sortable: false,
          groupable: false,
          operators: ['eq'],
          filter: ({ value }) => sql`e.branch = ${value}`,
        },
      },
      where: [sql`e.branch IN (${'a'})`, null, { strings: [''], values: [] }],
    },
    { execute },
  );

  it('always applies the row scope, also around "or"', async () => {
    const filter: FilterExpression = {
      logic: 'or',
      filters: [
        { field: 'id', op: 'isNotEmpty' },
        { field: 'branch', op: 'eq', value: 'b' },
      ],
    };
    expect((await scoped.load({ take: 10, filter })).data).toEqual([
      { id: 1, kind: 'a' },
      { id: 2, kind: 'a' },
    ]);
    expect(
      (await scoped.groups({ group: { field: 'branch', dir: 'asc' }, take: 10 })).groups,
    ).toEqual([{ value: 'a', count: 2, summary: {} }]);
  });

  it('refuses anything outside the definition', async () => {
    const refuse = async (request: unknown, code: string) => {
      const error = await scoped.handle(request).catch((reason: unknown) => reason);
      expect(error).toBeInstanceOf(QueryError);
      expect((error as QueryError).code).toBe(code);
    };
    const load = (extra: object) => ({ op: 'load', take: 5, ...extra });
    await refuse(null, 'INVALID_REQUEST');
    await refuse({ op: 'drop' }, 'INVALID_REQUEST');
    await refuse(load({ take: 1e9 }), 'TOO_LARGE');
    await refuse(load({ skip: '0; DROP TABLE "Event"' }), 'INVALID_REQUEST');
    await refuse(
      load({ sort: [{ field: 'id"; DROP TABLE "Event"; --', dir: 'asc' }] }),
      'UNKNOWN_FIELD',
    );
    await refuse(load({ sort: [{ field: 'id', dir: 'asc; DROP' }] }), 'INVALID_REQUEST');
    await refuse(load({ sort: [{ field: 'kind', dir: 'asc' }] }), 'UNSUPPORTED_SORT');
    await refuse(load({ filter: { field: 'constructor', op: 'isEmpty' } }), 'UNKNOWN_FIELD');
    await refuse(
      load({ filter: { field: 'kind', op: 'contains', value: 'a' } }),
      'UNSUPPORTED_FILTER',
    );
    await refuse(load({ filter: { field: 'id', op: 'eq', value: '1 OR 1=1' } }), 'INVALID_VALUE');
    await refuse(load({ summary: [{ field: 'branch', type: 'sum' }] }), 'UNSUPPORTED_SUMMARY');
    await refuse({ op: 'groups', group: { field: 'kind', dir: 'asc' } }, 'UNSUPPORTED_GROUP');
    let deep: object = { field: 'id', op: 'isEmpty' };
    for (let i = 0; i < 20; i++) deep = { logic: 'and', filters: [deep] };
    await refuse(load({ filter: deep }), 'TOO_LARGE');
  });

  it('searches the extra places a resource names, within its scope', async () => {
    const handler = createHandler(
      {
        from: '"Event" e',
        key: 'id',
        fields: { id: { sql: 'e.id', type: 'number' }, name: { sql: "'x'", type: 'string' } },
        where: [sql`e.id < 4`],
        searchAlso: (text) => sql`e.branch = ${text}`,
      },
      { execute },
    );
    const ids = async (text: string, fields: string[]) =>
      (await handler.load({ take: 10, search: { text, fields } })).data.map((row) => row.id);
    expect(await ids('b', ['name'])).toEqual([3]);
    expect(await ids('b', [])).toEqual([3]);
    expect(await ids('x', ['name'])).toEqual([1, 2, 3]);
    expect(await ids('none', ['name'])).toEqual([]);
  });

  it('describes what it supports', () => {
    expect(scoped.describe().kind).toEqual({
      type: 'string',
      sortable: false,
      groupable: false,
      searchable: true,
      operators: ['eq'],
    });
  });
});

it('serves a remote source from end to end, in chunks', async () => {
  const requests: string[] = [];
  const source = createRemoteSource<Person>({
    key: 'id',
    chunkSize: 80,
    // Through JSON and back, as over a network.
    send: async (request) => {
      requests.push(request.op);
      return JSON.parse(JSON.stringify(await handler.handle(JSON.parse(JSON.stringify(request)))));
    },
  });
  const all = await source.load({ sort: [{ field: 'id', dir: 'asc' }], summary });
  expect(all.data).toEqual(people);
  expect(all.summary?.['sum:amount']).toBeCloseTo(
    people.reduce((sum, person) => sum + (person.amount ?? 0), 0),
  );
  expect(requests).toEqual(['load', 'load', 'load', 'load']);
  expect((await source.describe?.())?.amount?.type).toBe('number');
});
