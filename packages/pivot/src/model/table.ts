import {
  type CellRange,
  type ExportTable,
  excelFormatOf,
  type FormatName,
  type Formatter,
  getValue,
  type SummaryType,
} from '@nasaq/core';
import type { PivotArea, PivotChartData, PivotDisplay, PivotState } from '../types';
import { type AxisHeader, type AxisLayout, type AxisLine, layoutAxis } from './axis';
import { buildPivot, type Dimension, type PivotNode, type PivotResult } from './engine';
import {
  defaultSummary,
  dimensionLabel,
  dimensionValue,
  type LabelText,
  type ResolvedField,
} from './fields';

export interface DataField<T> {
  field: ResolvedField<T>;
  type: SummaryType;
  display: PivotDisplay;
  format: FormatName;
}

/** A calculated pivot grid, ready to be drawn, exported or charted. */
export interface PivotTable<T> {
  records: T[];
  result: PivotResult;
  rowFields: ResolvedField<T>[];
  columnFields: ResolvedField<T>[];
  data: DataField<T>[];
  rows: AxisLayout;
  columns: AxisLayout;
  labelOf(header: AxisLine): string;
  /** What the cell shows, shares of totals included. */
  valueAt(row: AxisLine, column: AxisLine, data: number): number | null;
}

export interface TableText extends LabelText {
  grandTotal: string;
  total(name: string): string;
}

export type PivotCalculation<T> = Pick<PivotTable<T>, 'records' | 'result' | 'data'> & {
  byId: Map<string, ResolvedField<T>>;
};

const fieldsIn = <T>(
  byId: Map<string, ResolvedField<T>>,
  state: Pick<PivotState, 'areas'>,
  area: PivotArea,
) => state.areas[area].flatMap((id) => byId.get(id) ?? []);

export const valueKey = (value: unknown) => JSON.stringify(value);

/** The expensive part: reads every record. Collapsing and resizing do not repeat it. */
export function calculate<T>(
  source: readonly T[],
  fields: readonly ResolvedField<T>[],
  state: Pick<PivotState, 'areas' | 'sort' | 'summarySort' | 'excluded' | 'summaries' | 'displays'>,
): PivotCalculation<T> {
  const byId = new Map(fields.map((field) => [field.id, field]));
  const filters = Object.entries(state.excluded).flatMap(([id, keys]) => {
    const field = byId.get(id);
    // A field that is not on the grid should not filter it invisibly.
    const isPlaced = Object.values(state.areas).some((ids) => ids.includes(id));
    return field && isPlaced ? [{ field, keys: new Set(keys) }] : [];
  });
  const records = source.filter((row) =>
    filters.every(({ field, keys }) => !keys.has(valueKey(dimensionValue(field, row)))),
  );
  const data = fieldsIn(byId, state, 'data').map((field): DataField<T> => {
    const type = state.summaries[field.id] ?? defaultSummary(field);
    const display = state.displays[field.id] ?? field.display ?? 'value';
    return {
      field,
      type,
      display,
      format:
        display !== 'value' ? 'percent' : type === 'count' ? 'integer' : (field.format ?? 'number'),
    };
  });
  const dimension = (field: ResolvedField<T>): Dimension<T> => {
    const sort = state.summarySort[field.id];
    const measure = data.findIndex((item) => item.field.id === sort?.data);
    return {
      id: field.id,
      read: (row) => dimensionValue(field, row),
      dir: state.sort[field.id] ?? field.sort ?? 'asc',
      summarySort: sort && measure >= 0 ? { by: sort.by, measure } : undefined,
    };
  };
  const result = buildPivot(records, {
    rows: fieldsIn(byId, state, 'row').map(dimension),
    columns: fieldsIn(byId, state, 'column').map(dimension),
    measures: data.map(({ field, type }) => ({ type, read: (row) => getValue(row, field.field) })),
  });
  return { byId, records, result, data };
}

export function layoutTable<T>(
  calculation: PivotCalculation<T>,
  state: Pick<PivotState, 'areas' | 'collapsed' | 'options'>,
  format: Formatter,
  text: TableText,
): PivotTable<T> {
  const { byId, records, result, data } = calculation;
  const rowFields = fieldsIn(byId, state, 'row');
  const columnFields = fieldsIn(byId, state, 'column');
  const collapsed = new Set(state.collapsed);
  const { options } = state;

  function valueAt(row: AxisLine, column: AxisLine, index: number): number | null {
    const own = result.value(row.node, column.node, index);
    const display = data[index]?.display ?? 'value';
    if (own === null || display === 'value') return own;
    const whole = result.value(
      display === 'percentOfRow' ? row.node : result.rows,
      display === 'percentOfColumn' ? column.node : result.columns,
      index,
    );
    return whole ? own / whole : null;
  }

  return {
    records,
    result,
    data,
    rowFields,
    columnFields,
    rows: layoutAxis(result.rows, {
      depth: rowFields.length,
      collapsed,
      totals: options.rowTotals,
      grandTotal: options.rowGrandTotal,
    }),
    columns: layoutAxis(result.columns, {
      depth: columnFields.length,
      collapsed,
      totals: options.columnTotals,
      grandTotal: options.columnGrandTotal,
    }),
    valueAt,
    labelOf({ node, kind }) {
      if (kind === 'grand') return text.grandTotal;
      const field = byId.get(node.dimension ?? '');
      const label = field ? dimensionLabel(field, node.value, format, text) : String(node.value);
      return kind === 'total' ? text.total(label) : label;
    },
  };
}

/** Whether a record belongs to a row or column: the question behind drilling down. */
export function belongsTo<T>(fields: readonly ResolvedField<T>[], path: readonly PivotNode[]) {
  return (row: T) =>
    path.every((node, level) => {
      const field = fields[level];
      return field !== undefined && dimensionValue(field, row) === node.value;
    });
}

/** Writes the headers of one axis into a rectangle of labels. */
function placeHeaders(
  headers: readonly AxisHeader[],
  labelOf: (header: AxisHeader) => string,
  place: (header: AxisHeader, lineOffset: number, levelOffset: number, label: string) => void,
  repeat: boolean,
) {
  for (const header of headers) {
    const label = labelOf(header);
    for (let line = 0; line < header.to - header.from; line++) {
      for (let level = 0; level < header.levelSpan; level++) {
        place(header, line, level, repeat || (line === 0 && level === 0) ? label : '');
      }
    }
  }
}

/** `repeat` fills merged cells with their label, so every line of a CSV stands alone. */
export function toPivotExport<T>(table: PivotTable<T>, repeat = false): ExportTable {
  const { rows, columns, data, rowFields, columnFields, labelOf, valueAt } = table;
  const rowLevels = Math.max(1, rowFields.length);
  const columnLevels = Math.max(1, columnFields.length);
  const measures = Math.max(1, data.length);
  const hasDataLevel = data.length > 1;
  const headHeight = columnLevels + (hasDataLevel ? 1 : 0);
  const width = rowLevels + columns.lines.length * measures;
  const headRows = Array.from({ length: headHeight }, () => Array<string>(width).fill(''));
  const merges: CellRange[] = [];
  const addMerge = (range: CellRange) => {
    if (range.fromRow !== range.toRow || range.fromColumn !== range.toColumn) merges.push(range);
  };

  const titles = headRows[headHeight - 1] as string[];
  rowFields.forEach((field, level) => {
    titles[level] = field.title;
  });
  placeHeaders(
    columns.headers,
    labelOf,
    (header, line, level, label) => {
      const at = rowLevels + (header.from + line) * measures;
      for (let m = 0; m < measures; m++) {
        (headRows[header.level + level] as string[])[at + m] = m === 0 || repeat ? label : '';
      }
    },
    repeat,
  );
  for (const header of columns.headers) {
    addMerge({
      fromRow: header.level,
      toRow: header.level + header.levelSpan - 1,
      fromColumn: rowLevels + header.from * measures,
      toColumn: rowLevels + header.to * measures - 1,
    });
  }
  if (hasDataLevel) {
    columns.lines.forEach((_, line) => {
      data.forEach(({ field }, m) => {
        titles[rowLevels + line * measures + m] = field.title;
      });
    });
  }

  const body = rows.lines.map((row): unknown[] => [
    ...Array<string>(rowLevels).fill(''),
    ...columns.lines.flatMap((column) =>
      data.length > 0 ? data.map((_, m) => valueAt(row, column, m)) : [null],
    ),
  ]);
  placeHeaders(
    rows.headers,
    labelOf,
    (header, line, level, label) => {
      (body[header.from + line] as unknown[])[header.level + level] = label;
    },
    repeat,
  );
  for (const header of rows.headers) {
    addMerge({
      fromRow: headHeight + header.from,
      toRow: headHeight + header.to - 1,
      fromColumn: header.level,
      toColumn: header.level + header.levelSpan - 1,
    });
  }

  return {
    headRows,
    merges,
    frozenColumns: rowLevels,
    rows: body,
    columns: Array.from({ length: width }, (_, index) => {
      if (index < rowLevels) return { title: '', width: 22 };
      const numberFormat = excelFormatOf(data[(index - rowLevels) % measures]?.format);
      return {
        title: '',
        type: 'number' as const,
        width: 16,
        ...(numberFormat ? { numberFormat } : {}),
      };
    }),
  };
}

/** Past this many, colors stop being distinguishable. */
const MAX_SERIES = 8;

/** The outermost rows against the outermost columns, for the first data field. */
export function toChartData<T>(table: PivotTable<T>): PivotChartData {
  const { result, data, labelOf } = table;
  const first = data[0];
  if (!first) return { data: [], series: [], format: 'number' };
  const asLine = (node: PivotNode): AxisLine => ({ node, kind: 'value' });
  const inner = result.columns.children;
  // With too many columns to tell apart, the chart shows the totals instead.
  const splits = inner.length > 0 && inner.length <= MAX_SERIES;
  const nodes = splits ? inner : [result.columns];
  return {
    format: first.type === 'count' ? 'integer' : (first.field.format ?? 'number'),
    series: nodes.map((node, index) => ({
      field: `s${index}`,
      label: splits ? labelOf(asLine(node)) : first.field.title,
    })),
    data: (result.rows.children.length > 0 ? result.rows.children : [result.rows]).map((row) => ({
      category: row.level < 0 ? first.field.title : labelOf(asLine(row)),
      ...Object.fromEntries(
        nodes.map((column, index) => [`s${index}`, result.value(row, column, 0) ?? 0]),
      ),
    })),
  };
}
