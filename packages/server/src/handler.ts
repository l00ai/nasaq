import {
  type DataRequest,
  type FieldCapabilities,
  type GroupLoadResult,
  type GroupSummary,
  type LoadResult,
  type SummaryDescriptor,
  type SummaryValues,
  summaryKey,
} from '@nasaq/core';
import { Compiler } from './compile';
import { parseRequest } from './request';
import { capabilitiesOf, type FieldDefinition, type ResourceDefinition } from './resource';
import { join, raw, render, type Sql, sql } from './sql';

export interface HandlerOptions {
  /**
   * Runs a query with numbered placeholders and returns its rows, e.g.
   * `(text, values) => prisma.$queryRawUnsafe(text, ...values)`.
   */
  execute(text: string, values: unknown[]): Promise<readonly Record<string, unknown>[]>;
  /** Whose days "today" and date filters mean. Defaults to the server's zone. */
  timeZone?: string;
}

export interface ResourceHandler<Row> {
  load(request: Omit<Extract<DataRequest, { op: 'load' }>, 'op'>): Promise<LoadResult<Row>>;
  groups(request: Omit<Extract<DataRequest, { op: 'groups' }>, 'op'>): Promise<GroupLoadResult>;
  describe(): Record<string, FieldCapabilities>;
  /** Answers whatever a client sent, after checking it. Throws `QueryError` to refuse. */
  handle(input: unknown): Promise<unknown>;
}

const toNumber = (value: unknown): number | null =>
  value === null || value === undefined ? null : Number(value);

function readSummary(
  row: Record<string, unknown> | undefined,
  summary: readonly SummaryDescriptor[],
): SummaryValues {
  return Object.fromEntries(
    summary.map((item, index) => [summaryKey(item), toNumber(row?.[`s${index}`])]),
  );
}

function readGroupValue(field: FieldDefinition, value: unknown): GroupSummary['value'] {
  if (value === null || value === undefined) return null;
  if (field.type === 'number') return Number(value);
  return typeof value === 'boolean' ? value : String(value);
}

export function createHandler<Row = Record<string, unknown>>(
  resource: ResourceDefinition<Row>,
  options: HandlerOptions,
): ResourceHandler<Row> {
  const compiler = new Compiler(resource as ResourceDefinition<unknown>, {
    timeZone: options.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
  const run = (query: Sql) => {
    const { text, values } = render(query);
    return options.execute(text, values);
  };
  const numeric = Object.entries(resource.fields)
    .filter(([, field]) => field.type === 'number' && !field.internal)
    .map(([name]) => name);

  const handler: ResourceHandler<Row> = {
    async load({ skip = 0, take = 0, sort = [], summary = [], filter, search }) {
      const from = compiler.from();
      const where = compiler.where({
        ...(filter ? { filter } : {}),
        ...(search ? { search } : {}),
      });
      const totals = join([raw('COUNT(*)::text AS "count"'), ...compiler.summaries(summary)], ', ');
      const key = compiler.expression(compiler.field(resource.key));
      const order = compiler.orderBy(sort);
      const page = sql`LIMIT ${raw(String(take))} OFFSET ${raw(String(skip))}`;
      const [[total], rows] = await Promise.all([
        run(sql`SELECT ${totals} FROM ${from} ${where}`),
        take > 0
          ? run(
              // The page's keys come first: PostgreSQL would otherwise work out every
              // column of each row it skips, and a long list would slow down as it scrolls.
              sql`SELECT ${compiler.columns()} FROM ${from} WHERE ${key} IN (SELECT ${key} FROM ${from} ${where} ${order} ${page}) ${order}`,
            )
          : [],
      ]);
      const read = rows.map((row) => {
        const copy = { ...row };
        for (const name of numeric) copy[name] = toNumber(copy[name]);
        return copy;
      });
      return {
        data: resource.map ? await resource.map(read) : (read as Row[]),
        totalCount: Number(total?.count ?? 0),
        summary: readSummary(total, summary),
      };
    },

    async groups({ group, skip = 0, take = 0, summary = [], filter, search }) {
      const field = compiler.field(group.field);
      const where = compiler.where({
        ...(filter ? { filter } : {}),
        ...(search ? { search } : {}),
      });
      const columns = join(
        [
          sql`${compiler.groupKey(group.field)} AS "value"`,
          raw('COUNT(*)::text AS "count"'),
          raw('(COUNT(*) OVER ())::text AS "total"'),
          ...compiler.summaries(summary),
        ],
        ', ',
      );
      const order = raw(group.dir === 'desc' ? 'DESC' : 'ASC');
      const rows = await run(
        sql`SELECT ${columns} FROM ${compiler.from()} ${where} GROUP BY 1 ORDER BY 1 ${order} NULLS LAST LIMIT ${raw(String(take))} OFFSET ${raw(String(skip))}`,
      );
      return {
        totalCount: Number(rows[0]?.total ?? 0),
        groups: rows.map((row) => ({
          value: readGroupValue(field, row.value),
          count: Number(row.count),
          summary: readSummary(row, summary),
        })),
      };
    },

    describe: () =>
      Object.fromEntries(
        Object.entries(resource.fields).map(([name, field]) => [name, capabilitiesOf(field)]),
      ),

    async handle(input) {
      const request = parseRequest(input);
      if (request.op === 'describe') return handler.describe();
      return request.op === 'load' ? handler.load(request) : handler.groups(request);
    },
  };
  return handler;
}
