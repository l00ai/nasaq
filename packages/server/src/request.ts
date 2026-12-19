import type {
  DataRequest,
  FilterCondition,
  FilterExpression,
  FilterOperator,
  SearchDescriptor,
  SortDescriptor,
  SummaryDescriptor,
  SummaryType,
} from '@nasaq/core';
import { QueryError } from './errors';

/** Bounds on what one request may ask for, whoever sends it. */
export const LIMITS = {
  take: 1000,
  sort: 10,
  summaries: 50,
  conditions: 200,
  depth: 8,
  listValues: 5000,
  text: 500,
};

const OPERATORS = new Set<FilterOperator>([
  'eq',
  'neq',
  'contains',
  'notContains',
  'startsWith',
  'endsWith',
  'gt',
  'gte',
  'lt',
  'lte',
  'between',
  'in',
  'isEmpty',
  'isNotEmpty',
]);
const SUMMARIES = new Set<SummaryType>(['sum', 'avg', 'min', 'max', 'count']);

type Json = Record<string, unknown>;

function object(value: unknown, what: string): Json {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new QueryError('INVALID_REQUEST', `${what} must be an object`);
  }
  return value as Json;
}

function list(value: unknown, what: string, max: number): unknown[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new QueryError('INVALID_REQUEST', `${what} must be a list`);
  if (value.length > max) throw new QueryError('TOO_LARGE', `${what} has more than ${max} items`);
  return value;
}

function text(value: unknown, what: string): string {
  if (typeof value !== 'string') throw new QueryError('INVALID_REQUEST', `${what} must be text`);
  if (value.length > LIMITS.text) throw new QueryError('TOO_LARGE', `${what} is too long`);
  return value;
}

function count(value: unknown, what: string): number | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new QueryError('INVALID_REQUEST', `${what} must be a whole number`);
  }
  return value;
}

function sortItem(value: unknown): SortDescriptor {
  const { field, dir } = object(value, 'sort');
  if (dir !== 'asc' && dir !== 'desc') throw new QueryError('INVALID_REQUEST', 'sort direction');
  return { field: text(field, 'sort field'), dir };
}

function summaryItem(value: unknown): SummaryDescriptor {
  const { field, type } = object(value, 'summary');
  if (!SUMMARIES.has(type as SummaryType)) throw new QueryError('INVALID_REQUEST', 'summary type');
  return { field: text(field, 'summary field'), type: type as SummaryType };
}

function filterExpression(value: unknown, budget: { left: number }, depth = 0): FilterExpression {
  if (depth > LIMITS.depth) throw new QueryError('TOO_LARGE', 'filter is nested too deeply');
  const item = object(value, 'filter');
  if ('logic' in item) {
    if (item.logic !== 'and' && item.logic !== 'or') {
      throw new QueryError('INVALID_REQUEST', 'filter logic');
    }
    return {
      logic: item.logic,
      filters: list(item.filters, 'filters', LIMITS.conditions).map((child) =>
        filterExpression(child, budget, depth + 1),
      ),
    };
  }
  if (--budget.left < 0) throw new QueryError('TOO_LARGE', 'filter has too many conditions');
  if (!OPERATORS.has(item.op as FilterOperator)) {
    throw new QueryError('INVALID_REQUEST', 'filter operator');
  }
  const condition: FilterCondition = {
    field: text(item.field, 'filter field'),
    op: item.op as FilterOperator,
  };
  if (item.value !== undefined) condition.value = item.value;
  if (item.exact === true) condition.exact = true;
  if (Array.isArray(condition.value)) list(condition.value, 'filter value', LIMITS.listValues);
  return condition;
}

function common(body: Json) {
  const search = body.search === undefined ? undefined : object(body.search, 'search');
  return {
    ...(body.filter === undefined || body.filter === null
      ? {}
      : { filter: filterExpression(body.filter, { left: LIMITS.conditions }) }),
    ...(search
      ? {
          search: {
            text: text(search.text, 'search text'),
            fields: list(search.fields, 'search fields', 100).map((field) =>
              text(field, 'search field'),
            ),
          } satisfies SearchDescriptor,
        }
      : {}),
    summary: list(body.summary, 'summary', LIMITS.summaries).map(summaryItem),
  };
}

/** Turns untrusted input into a request, or refuses it. */
export function parseRequest(input: unknown): DataRequest {
  const body = object(input, 'request');
  if (body.op === 'describe') return { op: 'describe' };
  if (body.op !== 'load' && body.op !== 'groups') throw new QueryError('INVALID_REQUEST', 'op');
  const skip = count(body.skip, 'skip') ?? 0;
  const take = count(body.take, 'take') ?? LIMITS.take;
  if (take > LIMITS.take) throw new QueryError('TOO_LARGE', `take is limited to ${LIMITS.take}`);
  return body.op === 'load'
    ? {
        op: 'load',
        ...common(body),
        skip,
        take,
        sort: list(body.sort, 'sort', LIMITS.sort).map(sortItem),
      }
    : { op: 'groups', ...common(body), skip, take, group: sortItem(body.group) };
}
