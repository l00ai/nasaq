import {
  type DisplayText,
  displayValue,
  type ExportTable,
  excelFormatOf,
  type Formatter,
  getValue,
} from '@nasaq/core';
import type { ResolvedColumn } from './columns';

export type { DisplayText };

/** `row` is null where a value stands alone, as in summaries and filter descriptions. */
export function formatValue<T>(
  column: ResolvedColumn<T>,
  value: unknown,
  row: T | null,
  formatter: Formatter,
  text: DisplayText,
): string {
  const { type, format, options } = column;
  if (typeof format === 'function' && row !== null) return format(value, row, formatter);
  return displayValue(
    {
      type,
      ...(typeof format === 'string' ? { format } : {}),
      ...(options ? { options } : {}),
    },
    value,
    formatter,
    text,
  );
}

/** Numbers and dates stay typed in the spreadsheet; codes become their labels. */
export function toExportTable<T>(
  rows: readonly T[],
  columns: readonly ResolvedColumn<T>[],
  formatter: Formatter,
  text: DisplayText,
): ExportTable {
  return {
    columns: columns.map(({ title, type, width = 150, format }) => {
      const numberFormat = typeof format === 'string' ? excelFormatOf(format) : undefined;
      return {
        title,
        type,
        width: Math.round(width / 7),
        ...(numberFormat ? { numberFormat } : {}),
      };
    }),
    rows: rows.map((row) =>
      columns.map((column) => {
        const value = getValue(row, column.field);
        const isTyped = column.type === 'number' || column.type === 'date';
        return isTyped && !column.options
          ? value
          : formatValue(column, value, row, formatter, text);
      }),
    ),
  };
}
