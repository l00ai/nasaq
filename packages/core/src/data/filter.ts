import { normalizeText } from './text';
import type { FilterCondition, FilterExpression, FilterGroup, SearchDescriptor } from './types';
import { getValue, isEmptyValue, toDate, toDateKey } from './value';

export type Predicate = (row: unknown) => boolean;

export function isFilterGroup(expression: FilterExpression): expression is FilterGroup {
  return 'logic' in expression;
}

type Comparable = string | number;

function comparable(
  value: unknown,
  type: FilterCondition['type'],
  exact = false,
): Comparable | null {
  if (isEmptyValue(value)) return null;
  if (type === 'date') return toDateKey(value);
  if (value instanceof Date) return toDate(value)?.getTime() ?? null;
  if (typeof value === 'number') return value;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (type === 'number') {
    const number = Number(value);
    return Number.isNaN(number) ? null : number;
  }
  return exact ? String(value) : normalizeText(value);
}

function compileCondition(condition: FilterCondition): Predicate {
  const { field, op, value, type, exact } = condition;
  const read = (row: unknown) => comparable(getValue(row, field), type, exact);

  switch (op) {
    case 'isEmpty':
      return (row) => isEmptyValue(getValue(row, field));
    case 'isNotEmpty':
      return (row) => !isEmptyValue(getValue(row, field));
    case 'contains':
    case 'notContains':
    case 'startsWith':
    case 'endsWith': {
      const needle = normalizeText(value);
      const text = (row: unknown) => normalizeText(getValue(row, field));
      if (op === 'contains') return (row) => text(row).includes(needle);
      if (op === 'notContains') return (row) => !text(row).includes(needle);
      if (op === 'startsWith') return (row) => text(row).startsWith(needle);
      return (row) => text(row).endsWith(needle);
    }
    case 'in': {
      const options = new Set(
        (Array.isArray(value) ? value : [value]).map((item) => comparable(item, type, exact)),
      );
      return (row) => options.has(read(row));
    }
    case 'between': {
      const [rawFrom, rawTo] = Array.isArray(value) ? value : [];
      const from = comparable(rawFrom, type, exact);
      const to = comparable(rawTo, type, exact);
      return (row) => {
        const current = read(row);
        if (current === null) return false;
        return (from === null || current >= from) && (to === null || current <= to);
      };
    }
    default: {
      const target = comparable(value, type, exact);
      if (op === 'eq') return (row) => read(row) === target;
      if (op === 'neq') return (row) => read(row) !== target;
      return (row) => {
        const current = read(row);
        // Ordering against "nothing" is never true, matching SQL semantics.
        if (current === null || target === null) return false;
        if (op === 'gt') return current > target;
        if (op === 'gte') return current >= target;
        if (op === 'lt') return current < target;
        return current <= target;
      };
    }
  }
}

/** Compiles once, then runs per row: constants are normalized a single time. */
export function compileFilter(expression: FilterExpression): Predicate {
  if (!isFilterGroup(expression)) return compileCondition(expression);
  const predicates = expression.filters.map(compileFilter);
  if (predicates.length === 0) return () => true;
  return expression.logic === 'and'
    ? (row) => predicates.every((test) => test(row))
    : (row) => predicates.some((test) => test(row));
}

/** Every word must appear in at least one of the fields. */
export function compileSearch({ text, fields }: SearchDescriptor): Predicate {
  const words = normalizeText(text).split(/\s+/).filter(Boolean);
  if (words.length === 0) return () => true;
  return (row) => {
    const haystack = fields.map((field) => normalizeText(getValue(row, field)));
    return words.every((word) => haystack.some((value) => value.includes(word)));
  };
}

/** Joins the filters that are present; `undefined` when none is. */
export function combineFilters(
  ...filters: (FilterExpression | null | undefined)[]
): FilterExpression | undefined {
  const present = filters.filter((filter): filter is FilterExpression => Boolean(filter));
  return present.length > 1 ? { logic: 'and', filters: present } : present[0];
}
