import {
  type DisplayText,
  displayValue,
  type Formatter,
  getValue,
  isEmptyValue,
  type SummaryType,
  toDate,
  toDateKey,
  type ValueType,
} from '@nasaq/core';
import type { PivotField } from '../types';

export interface ResolvedField<T> extends PivotField<T> {
  id: string;
  type: ValueType;
}

export function resolveFields<T>(fields: readonly PivotField<T>[]): ResolvedField<T>[] {
  return fields.map((field) => ({
    ...field,
    id: field.id ?? (field.interval ? `${field.field}:${field.interval}` : field.field),
    type: field.type ?? (field.interval ? 'date' : 'string'),
  }));
}

export function defaultSummary<T>(field: ResolvedField<T>): SummaryType {
  return field.summary ?? (field.type === 'number' ? 'sum' : 'count');
}

/** The value a record is grouped by; null when it has none. */
export function dimensionValue<T>(
  field: ResolvedField<T>,
  row: T,
): string | number | boolean | null {
  const raw = getValue(row, field.field);
  if (isEmptyValue(raw)) return null;
  if (field.type !== 'date') {
    return typeof raw === 'number' || typeof raw === 'boolean' ? raw : String(raw);
  }
  const date = toDate(raw);
  if (!date) return null;
  switch (field.interval) {
    case 'year':
      return date.getFullYear();
    case 'quarter':
      return Math.floor(date.getMonth() / 3) + 1;
    case 'month':
      return date.getMonth() + 1;
    case 'weekday':
      return date.getDay();
    case 'yearMonth':
      return (toDateKey(date) as string).slice(0, 7);
    default:
      return toDateKey(date);
  }
}

export interface LabelText extends DisplayText {
  blank: string;
  quarter(number: string): string;
}

export function dimensionLabel<T>(
  field: ResolvedField<T>,
  value: unknown,
  format: Formatter,
  text: LabelText,
): string {
  if (value === null) return text.blank;
  switch (field.interval) {
    case 'year':
      // A year is a name, not a quantity: no thousands separator.
      return format.number(value, { useGrouping: false });
    case 'quarter':
      return text.quarter(format.number(value));
    case 'month':
      return format.date(new Date(2000, Number(value) - 1, 1), { month: 'long' });
    case 'weekday':
      // 2 January 2000 was a Sunday, which is day 0.
      return format.date(new Date(2000, 0, 2 + Number(value)), { weekday: 'long' });
    case 'yearMonth':
      return format.date(`${value}-01`, { month: 'short', year: 'numeric' });
    default:
      return displayValue(field, value, format, text) || text.blank;
  }
}
