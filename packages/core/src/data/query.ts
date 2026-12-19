import { compileFilter, compileSearch } from './filter';
import type {
  GroupLoadOptions,
  GroupLoadResult,
  GroupSummary,
  LoadOptions,
  LoadResult,
  SortDescriptor,
  SummaryDescriptor,
  SummaryValues,
} from './types';
import { getValue, isEmptyValue, toDateKey } from './value';

const collator = new Intl.Collator(['ar', 'en'], { numeric: true, sensitivity: 'base' });

/** Empty values are equal to each other; callers decide where they go. */
export function compareValues(a: unknown, b: unknown): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
  if (typeof a === 'boolean' && typeof b === 'boolean') return Number(a) - Number(b);
  return collator.compare(String(a), String(b));
}

/** Stable sort into a new array. Empty values stay last in both directions. */
export function sortRows<T>(rows: readonly T[], sort: readonly SortDescriptor[]): T[] {
  if (sort.length === 0) return rows.slice();
  const decorated = rows.map((row) => ({
    row,
    values: sort.map(({ field }) => getValue(row, field)),
  }));
  decorated.sort((left, right) => {
    for (let i = 0; i < sort.length; i++) {
      const a = left.values[i];
      const b = right.values[i];
      const aEmpty = isEmptyValue(a);
      const bEmpty = isEmptyValue(b);
      if (aEmpty || bEmpty) {
        if (aEmpty && bEmpty) continue;
        return aEmpty ? 1 : -1;
      }
      const order = compareValues(a, b);
      if (order !== 0) return sort[i]?.dir === 'desc' ? -order : order;
    }
    return 0;
  });
  return decorated.map(({ row }) => row);
}

export function summaryKey({ type, field }: SummaryDescriptor): string {
  return `${type}:${field}`;
}

export function summarize(
  rows: readonly unknown[],
  summaries: readonly SummaryDescriptor[],
): SummaryValues {
  const result: SummaryValues = {};
  for (const summary of summaries) {
    let sum = 0;
    let count = 0;
    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;
    for (const row of rows) {
      const value = getValue(row, summary.field);
      if (isEmptyValue(value)) continue;
      if (summary.type === 'count') {
        count++;
        continue;
      }
      const number = Number(value);
      if (Number.isNaN(number)) continue;
      count++;
      sum += number;
      if (number < min) min = number;
      if (number > max) max = number;
    }
    const values = { sum, count, avg: sum / count, min, max };
    // An average, minimum or maximum of nothing is unknown, not zero.
    const undefinedResult = count === 0 && summary.type !== 'sum' && summary.type !== 'count';
    result[summaryKey(summary)] = undefinedResult ? null : values[summary.type];
  }
  return result;
}

/** Runs a complete query in memory: search, filter, summarize, sort, page. */
export function queryRows<T>(rows: readonly T[], options: LoadOptions = {}): LoadResult<T> {
  const { filter, search, sort = [], summary, skip = 0, take } = options;
  let matched = rows;
  if (search?.text) matched = matched.filter(compileSearch(search));
  if (filter) matched = matched.filter(compileFilter(filter));
  const sorted = sortRows(matched, sort);
  return {
    data: skip === 0 && take === undefined ? sorted : sorted.slice(skip, skip + (take ?? Infinity)),
    totalCount: matched.length,
    ...(summary ? { summary: summarize(matched, summary) } : {}),
  };
}

/** Days for dates, so that a timestamp groups with its day. */
function groupValue(value: unknown): GroupSummary['value'] {
  if (isEmptyValue(value)) return null;
  if (value instanceof Date) return toDateKey(value);
  return typeof value === 'number' || typeof value === 'boolean' ? value : String(value);
}

/** Distinct values of a field in memory: the reference for what servers must answer. */
export function queryGroups(
  rows: readonly unknown[],
  { group, filter, search, summary = [], skip = 0, take }: GroupLoadOptions,
): GroupLoadResult {
  const { data } = queryRows(rows, {
    ...(filter ? { filter } : {}),
    ...(search ? { search } : {}),
  });
  const found = new Map<GroupSummary['value'], unknown[]>();
  for (const row of data) {
    const value = groupValue(getValue(row, group.field));
    const members = found.get(value);
    if (members) members.push(row);
    else found.set(value, [row]);
  }
  const groups = sortRows(
    Array.from(found, ([value, members]) => ({ value, members })),
    [{ field: 'value', dir: group.dir }],
  );
  return {
    totalCount: groups.length,
    groups: groups
      .slice(skip, take === undefined ? undefined : skip + take)
      .map(({ value, members }) => ({
        value,
        count: members.length,
        summary: summarize(members, summary),
      })),
  };
}
