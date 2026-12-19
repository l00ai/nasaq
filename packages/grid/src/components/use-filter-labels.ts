import { type FilterExpression, isFilterGroup } from '@nasaq/core';
import { isOptionSource, type OptionValue, type SelectOption } from '@nasaq/ui';
import { useEffect, useState } from 'react';
import type { ResolvedColumn } from '../model/columns';
import { filterOptionsOf } from './operators';

/** The chosen values of each field, for fields that filter by choosing. */
function chosenValues(filter: FilterExpression | undefined): Map<string, OptionValue[]> {
  const found = new Map<string, OptionValue[]>();
  const visit = (expression: FilterExpression) => {
    if (isFilterGroup(expression)) expression.filters.forEach(visit);
    else {
      const values = Array.isArray(expression.value) ? expression.value : [expression.value];
      found.set(expression.field, [
        ...(found.get(expression.field) ?? []),
        ...values.filter((value) => value !== null && value !== undefined),
      ]);
    }
  };
  if (filter) visit(filter);
  return found;
}

/** Names for filtered values, asking the server for those only it knows. */
export function useFilterLabels<T>(
  filter: FilterExpression | undefined,
  columns: readonly ResolvedColumn<T>[],
): (field: string, value: unknown) => string | undefined {
  const [loaded, setLoaded] = useState<Record<string, readonly SelectOption<OptionValue>[]>>({});
  const filterKey = JSON.stringify(filter);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the filter is compared by content
  useEffect(() => {
    let ignore = false;
    for (const [field, values] of chosenValues(filter)) {
      const column = columns.find((item) => item.field === field);
      const options = column && filterOptionsOf(column);
      if (!options || !isOptionSource(options) || values.length === 0) continue;
      options.find(values).then(
        (found) => {
          if (!ignore) setLoaded((current) => ({ ...current, [field]: found }));
        },
        // Without a name the value itself is shown.
        () => {},
      );
    }
    return () => {
      ignore = true;
    };
  }, [filterKey, columns]);

  return (field, value) => {
    const column = columns.find((item) => item.field === field);
    const options = column && filterOptionsOf(column);
    if (!options) return undefined;
    const known = isOptionSource(options) ? (loaded[field] ?? []) : options;
    return known.find((option) => option.value === value)?.label;
  };
}
