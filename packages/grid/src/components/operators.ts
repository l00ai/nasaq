import type { FilterOperator, ValueType } from '@nasaq/core';
import { isOptionSource, type OptionValue, type SelectOptions } from '@nasaq/ui';
import type { ResolvedColumn } from '../model/columns';

const ORDERED: FilterOperator[] = [
  'eq',
  'neq',
  'gt',
  'gte',
  'lt',
  'lte',
  'between',
  'isEmpty',
  'isNotEmpty',
];

const OPERATORS: Record<ValueType, FilterOperator[]> = {
  string: [
    'contains',
    'notContains',
    'startsWith',
    'endsWith',
    'eq',
    'neq',
    'isEmpty',
    'isNotEmpty',
  ],
  number: ORDERED,
  date: ORDERED,
  boolean: ['eq'],
};

/** What a filter offers to choose from, if it offers choices at all. */
export function filterOptionsOf<T>(
  column: ResolvedColumn<T>,
): SelectOptions<OptionValue> | undefined {
  return column.filterOptions ?? column.options;
}

/** The first one is the default. */
export function operatorsOf<T>(column: ResolvedColumn<T>): readonly FilterOperator[] {
  if (column.filterOperators) return column.filterOperators;
  const options = filterOptionsOf(column);
  if (!options) return OPERATORS[column.type];
  return [isOptionSource(options) ? 'eq' : 'in', 'isEmpty', 'isNotEmpty'];
}

/** Whether the header offers the list of values found in the data. */
export function offersValues<T>(column: ResolvedColumn<T>): boolean {
  if (column.filterOperators) return column.filterOperators.includes('in');
  const options = filterOptionsOf(column);
  return !options || !isOptionSource(options);
}

/** Compact signs for the filter row, as in mathematical notation. */
export const OPERATOR_SIGNS: Record<FilterOperator, string> = {
  contains: '⊇',
  notContains: '⊉',
  startsWith: 'a…',
  endsWith: '…a',
  eq: '=',
  neq: '≠',
  gt: '>',
  gte: '≥',
  lt: '<',
  lte: '≤',
  between: '↔',
  in: '∈',
  isEmpty: '∅',
  isNotEmpty: '∃',
};
