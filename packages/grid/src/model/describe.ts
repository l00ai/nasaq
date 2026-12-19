import { type FilterExpression, type Formatter, isFilterGroup } from '@nasaq/core';
import type { GridTranslate } from '../components/context';
import type { ResolvedColumn } from './columns';
import { type DisplayText, formatValue } from './display';

export interface FilterToken {
  kind: 'field' | 'condition' | 'logic' | 'bracket';
  text: string;
}

const MAX_LISTED = 4;

/** Spells a filter out in words, for the filter panel. */
export function describeFilter<T>(
  expression: FilterExpression,
  columns: readonly ResolvedColumn<T>[],
  format: Formatter,
  text: DisplayText,
  t: GridTranslate,
  /** Labels of choices, which the column itself may not know. */
  labelOf: (field: string, value: unknown) => string | undefined = () => undefined,
): FilterToken[] {
  if (isFilterGroup(expression)) {
    return expression.filters.flatMap((child, index): FilterToken[] => {
      const inner = describeFilter(child, columns, format, text, t, labelOf);
      const nested = isFilterGroup(child) && child.filters.length > 1;
      return [
        ...(index > 0
          ? [
              {
                kind: 'logic' as const,
                text: t(expression.logic === 'and' ? 'grid.and' : 'grid.or'),
              },
            ]
          : []),
        ...(nested ? [{ kind: 'bracket' as const, text: '(' }] : []),
        ...inner,
        ...(nested ? [{ kind: 'bracket' as const, text: ')' }] : []),
      ];
    });
  }
  const { field } = expression;
  let { op, value } = expression;
  // A list of one reads better as what it amounts to.
  if (op === 'in' && Array.isArray(value) && value.length === 1) {
    op = 'eq';
    value = value[0];
  }
  const column = columns.find((item) => item.field === field);
  const show = (item: unknown) =>
    labelOf(field, item) ??
    (column
      ? formatValue(column, item, null, format, text) || t('grid.blank')
      : String(item ?? ''));
  let words = t(`grid.op.${op}`);
  if (op === 'between') {
    const [from, to] = (value as unknown[] | undefined) ?? [];
    words += ` ${show(from)} – ${show(to)}`;
  } else if (op === 'in') {
    const items = (value as unknown[] | undefined) ?? [];
    const listed = format.list(items.slice(0, MAX_LISTED).map(show));
    words += ` ${listed}${items.length > MAX_LISTED ? ` +${format.number(items.length - MAX_LISTED)}` : ''}`;
  } else if (op !== 'isEmpty' && op !== 'isNotEmpty') {
    words += ` ${show(value)}`;
  }
  return [
    { kind: 'field', text: column?.title ?? field },
    { kind: 'condition', text: words },
  ];
}
