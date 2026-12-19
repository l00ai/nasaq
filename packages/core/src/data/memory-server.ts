import { isFilterGroup } from './filter';
import { queryGroups, queryRows } from './query';
import type { DataRequest, RemoteSourceOptions } from './remote-source';
import { DataSourceError } from './source';
import type { FieldCapabilities, FilterExpression, FilterOperator, ValueType } from './types';

const ORDERED: FilterOperator[] = [
  'eq',
  'neq',
  'gt',
  'gte',
  'lt',
  'lte',
  'between',
  'in',
  'isEmpty',
  'isNotEmpty',
];

/** Every comparison that makes sense for a type; servers may support fewer. */
export const FIELD_OPERATORS: Readonly<
  Record<FieldCapabilities['type'], readonly FilterOperator[]>
> = {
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
  number: ORDERED,
  date: ORDERED,
  boolean: ['eq', 'neq', 'in', 'isEmpty', 'isNotEmpty'],
  json: [],
};

/**
 * Answers the requests of a remote source from rows in memory: a stand-in for a real server
 * in tests, demos and while the server side is still being written.
 */
export function createMemoryServer(
  rows: readonly unknown[],
  fields: Readonly<Record<string, ValueType>>,
): (request: DataRequest) => Promise<unknown> {
  /** A server knows its own types, whatever the client says. */
  function typed(expression: FilterExpression): FilterExpression {
    if (isFilterGroup(expression)) {
      return { ...expression, filters: expression.filters.map(typed) };
    }
    const type = fields[expression.field];
    if (!type) throw new DataSourceError(`Unknown field: ${expression.field}`, 400);
    return { ...expression, type };
  }
  return async (request) => {
    if (request.op === 'describe') {
      return Object.fromEntries(
        Object.entries(fields).map(([name, type]): [string, FieldCapabilities] => [
          name,
          {
            type,
            sortable: true,
            groupable: true,
            searchable: type === 'string',
            operators: FIELD_OPERATORS[type],
          },
        ]),
      );
    }
    const query = { ...request, ...(request.filter ? { filter: typed(request.filter) } : {}) };
    return query.op === 'load' ? queryRows(rows, query) : queryGroups(rows, query);
  };
}

/** Wraps `send` so that answers take a while, to see what people on slow networks see. */
export function withDelay(
  send: RemoteSourceOptions<unknown>['send'],
  milliseconds: number,
): RemoteSourceOptions<unknown>['send'] {
  return async (request, signal) => {
    await new Promise((resolve) => setTimeout(resolve, milliseconds));
    return send(request, signal);
  };
}
