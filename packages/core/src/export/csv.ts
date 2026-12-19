import type { ValueType } from '../data/types';
import { toDateKey } from '../data/value';
import type { ExportTable } from './table';

/** Spreadsheets execute cells that start with these, so exported text must not. */
const FORMULA_START = /^[=+\-@\t\r]/;

function cell(value: unknown, type?: ValueType): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  // An instant belongs to the day it has here, as in the grid, not to its day in UTC.
  const day = type === 'date' || value instanceof Date ? toDateKey(value) : null;
  if (day) return day;
  let text = String(value);
  if (FORMULA_START.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toCsv({ columns, rows, headRows }: ExportTable): string {
  const head = headRows ?? [columns.map((column) => column.title)];
  return [
    ...head.map((row) => row.map((title) => cell(title))),
    ...rows.map((row) => row.map((value, index) => cell(value, columns[index]?.type))),
  ]
    .map((row) => row.join(','))
    .join('\r\n');
}

/** The byte-order mark is what makes Excel read Arabic correctly. */
export function toCsvBlob(table: ExportTable): Blob {
  return new Blob(['\ufeff', toCsv(table)], { type: 'text/csv;charset=utf-8' });
}
