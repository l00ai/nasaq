import type { ValueType } from '../data/types';
import { isEmptyValue } from '../data/value';
import type { FormatName, Formatter } from './formatter';

export interface DisplayRules {
  type?: ValueType;
  format?: FormatName;
  /** Turns stored codes into labels. */
  options?: readonly { value: unknown; label: string }[];
}

export interface DisplayText {
  yes: string;
  no: string;
}

/** The one place that decides how a stored value reads, for grids, reports and exports. */
export function displayValue(
  { type, format, options }: DisplayRules,
  value: unknown,
  formatter: Formatter,
  text: DisplayText,
): string {
  const option = options?.find((item) => item.value === value);
  if (option) return option.label;
  if (isEmptyValue(value)) return '';
  if (format) return formatter.format(value, format);
  if (type === 'number') return formatter.number(value);
  if (type === 'date') return formatter.date(value);
  if (type === 'boolean') return value ? text.yes : text.no;
  return String(value);
}

const EXCEL_FORMATS: Partial<Record<FormatName, string>> = {
  currency: '#,##0.00',
  percent: '0.0%',
  integer: '#,##0',
  dateTime: 'yyyy-mm-dd hh:mm',
};

export function excelFormatOf(format: FormatName | undefined): string | undefined {
  return format && EXCEL_FORMATS[format];
}
