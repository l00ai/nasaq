import { type Formatter, getValue } from '@nasaq/core';
import type { ResolvedColumn } from './columns';
import { type DisplayText, formatValue } from './display';

const SAMPLE = 1000;
const CELL_PADDING = 20;
const HEADER_EXTRAS = 44;
const MAX_WIDTH = 480;

/** Measures the header and up to a thousand rows with the grid's own font. */
export function bestFitWidths<T>(
  columns: readonly ResolvedColumn<T>[],
  rows: readonly T[],
  element: Element,
  format: Formatter,
  text: DisplayText,
): Record<string, number> {
  const context = document.createElement('canvas').getContext('2d');
  if (!context) return {};
  const { fontSize, fontFamily } = getComputedStyle(element);
  const regular = `400 ${fontSize} ${fontFamily}`;
  const bold = `600 ${fontSize} ${fontFamily}`;
  return Object.fromEntries(
    columns.map((column) => {
      context.font = bold;
      let width = context.measureText(column.title).width + HEADER_EXTRAS;
      context.font = regular;
      for (const row of rows.slice(0, SAMPLE)) {
        const value = formatValue(column, getValue(row, column.field), row, format, text);
        width = Math.max(width, context.measureText(value).width + CELL_PADDING);
      }
      return [column.id, Math.min(MAX_WIDTH, Math.ceil(width))];
    }),
  );
}
