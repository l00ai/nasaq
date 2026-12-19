import { createFormatter } from '@nasaq/core';
import { describe, expect, it } from 'vitest';
import { pathOf } from './model/engine';
import { resolveFields } from './model/fields';
import { createState, pivotReducer } from './model/state';
import {
  belongsTo,
  calculate,
  layoutTable,
  type TableText,
  toChartData,
  toPivotExport,
} from './model/table';
import type { PivotField, PivotState } from './types';

interface Sale {
  region: string | null;
  product: string;
  date: string;
  amount: number | null;
}

const sales: Sale[] = [
  { region: 'North', product: 'Pen', date: '2025-02-10', amount: 10 },
  { region: 'North', product: 'Ink', date: '2025-11-01', amount: 30 },
  { region: 'North', product: 'Pen', date: '2026-02-03', amount: 5 },
  { region: 'South', product: 'Pen', date: '2026-05-20', amount: 100 },
  { region: null, product: 'Ink', date: '2026-01-01', amount: null },
];
const fields: PivotField<Sale>[] = [
  { field: 'region', title: 'Region', area: 'row' },
  { field: 'product', title: 'Product', area: 'row' },
  { field: 'date', title: 'Year', interval: 'year', area: 'column' },
  { field: 'amount', title: 'Amount', type: 'number', area: 'data' },
  { field: 'date', title: 'Quarter', interval: 'quarter' },
  { field: 'amount', id: 'average', title: 'Average', type: 'number', summary: 'avg' },
];
const text: TableText = {
  yes: 'Yes',
  no: 'No',
  blank: '(Blank)',
  grandTotal: 'Grand total',
  quarter: (number) => `Q${number}`,
  total: (name) => `${name} total`,
};
const resolved = resolveFields(fields);
const initial = createState(resolved, false);
const build = (state: PivotState = initial, rows = sales) =>
  layoutTable(calculate(rows, resolved, state), state, createFormatter({ locale: 'en' }), text);
const reduce = (...actions: Parameters<typeof pivotReducer>[1][]) =>
  actions.reduce(pivotReducer, initial);
/** The table as people read it: label, then cells. */
const grid = (table: ReturnType<typeof build>) =>
  table.rows.lines.map((row) => [
    table.labelOf(row),
    ...table.columns.lines.flatMap((column) =>
      table.data.map((_, index) => table.valueAt(row, column, index)),
    ),
  ]);

describe('summaries', () => {
  it('crosses rows with columns and adds totals only where they say something new', () => {
    const table = build();
    expect(table.columns.lines.map((line) => table.labelOf(line))).toEqual([
      '2025',
      '2026',
      'Grand total',
    ]);
    expect(grid(table)).toEqual([
      ['Ink', 30, null, 30],
      ['Pen', 10, 5, 15],
      ['North total', 40, 5, 45],
      // South has a single product, so a total would repeat it.
      ['Pen', null, 100, 100],
      ['Ink', null, null, null],
      ['Grand total', 40, 105, 145],
    ]);
  });

  it('averages records, not subtotals', () => {
    const table = build(
      reduce(
        { type: 'move', id: 'amount', area: null },
        { type: 'move', id: 'average', area: 'data' },
      ),
    );
    expect(grid(table).at(-1)).toEqual(['Grand total', 20, 52.5, 36.25]);
  });

  it('counts filled values for text', () => {
    const table = build(
      reduce(
        { type: 'move', id: 'region', area: 'data' },
        { type: 'move', id: 'amount', area: null },
      ),
    );
    expect(grid(table)).toEqual([
      ['Ink', 1, null, 1],
      ['Pen', 1, 2, 3],
      ['Grand total', 2, 2, 4],
    ]);
  });

  it('shows shares of the totals', () => {
    const share = (display: 'percentOfRow' | 'percentOfColumn' | 'percentOfTotal') =>
      grid(build(reduce({ type: 'display', id: 'amount', display }))).find(
        ([label]) => label === 'North total',
      );
    expect(share('percentOfRow')).toEqual(['North total', 40 / 45, 5 / 45, 1]);
    expect(share('percentOfColumn')).toEqual(['North total', 1, 5 / 105, 45 / 145]);
    expect(share('percentOfTotal')).toEqual(['North total', 40 / 145, 5 / 145, 45 / 145]);
  });
});

describe('arrangement', () => {
  it('collapses a value into one line and keeps its totals', () => {
    const north = build().result.rows.children[0]?.id ?? '';
    const table = build(reduce({ type: 'toggleNode', id: north }));
    expect(grid(table)[0]).toEqual(['North', 40, 5, 45]);
    expect(table.rows.headers[0]).toMatchObject({ level: 0, levelSpan: 2, expanded: false });
  });

  it('sorts by a summary of the other axis, empty results last', () => {
    const table = build(
      reduce(
        { type: 'move', id: 'product', area: null },
        { type: 'summarySort', id: 'region', sort: { by: '', data: 'amount' } },
      ),
    );
    expect(table.rows.lines.map(table.labelOf)).toEqual([
      'South',
      'North',
      '(Blank)',
      'Grand total',
    ]);
  });

  it('spans headers over the lines below them', () => {
    const table = build(reduce({ type: 'move', id: 'date:quarter', area: 'column' }));
    const spans = table.columns.headers.map((header) => [
      table.labelOf(header),
      header.level,
      header.levelSpan,
      header.from,
      header.to,
    ]);
    expect(spans).toEqual([
      ['2025', 0, 1, 0, 2],
      ['Q1', 1, 1, 0, 1],
      ['Q4', 1, 1, 1, 2],
      ['2025 total', 0, 2, 2, 3],
      ['2026', 0, 1, 3, 5],
      ['Q1', 1, 1, 3, 4],
      ['Q2', 1, 1, 4, 5],
      ['2026 total', 0, 2, 5, 6],
      ['Grand total', 0, 2, 6, 7],
    ]);
  });

  it('moves a field to the place it was dropped, also within its own area', () => {
    const { areas } = reduce({ type: 'move', id: 'region', area: 'row', index: 2 });
    expect(areas.row).toEqual(['product', 'region']);
    expect(reduce({ type: 'move', id: 'region', area: 'row', index: 1 }).areas.row).toEqual([
      'region',
      'product',
    ]);
    expect(reduce({ type: 'move', id: 'region', area: 'column', index: 0 }).areas).toMatchObject({
      row: ['product'],
      column: ['region', 'date:year'],
    });
  });

  it('works with no fields and with no records', () => {
    const empty = reduce(
      ...['region', 'product', 'date:year', 'amount'].map((id) => ({
        type: 'move' as const,
        id,
        area: null,
      })),
    );
    expect(grid(build(empty))).toEqual([['Grand total']]);
    expect(grid(build(initial, []))).toEqual([['Grand total', null]]);
    expect(toChartData(build(empty)).data).toEqual([]);
  });
});

describe('filters', () => {
  it('leaves out excluded values, only while the field is on the grid', () => {
    const exclude = { type: 'exclude', id: 'region', keys: ['"South"', 'null'] } as const;
    expect(grid(build(reduce(exclude))).at(-1)).toEqual(['Grand total', 40, 5, 45]);
    const hidden = build(reduce(exclude, { type: 'move', id: 'region', area: null }));
    expect(grid(hidden).at(-1)).toEqual(['Grand total', 40, 105, 145]);
  });

  it('finds the records behind a cell', () => {
    const table = build();
    const north = table.result.rows.children[0];
    const year = table.result.columns.children[1];
    if (!north || !year) throw new Error('missing nodes');
    const inRow = belongsTo(table.rowFields, pathOf(north));
    const inColumn = belongsTo(table.columnFields, pathOf(year));
    expect(sales.filter((row) => inRow(row) && inColumn(row))).toEqual([sales[2]]);
  });
});

describe('output', () => {
  const two = build(reduce({ type: 'move', id: 'average', area: 'data' }));

  it('exports merged headers, with numbers as numbers', () => {
    const table = toPivotExport(two);
    expect(table.headRows).toEqual([
      ['', '', '2025', '', '2026', '', 'Grand total', ''],
      ['Region', 'Product', 'Amount', 'Average', 'Amount', 'Average', 'Amount', 'Average'],
    ]);
    expect(table.rows[0]).toEqual(['North', 'Ink', 30, 30, null, null, 30, 30]);
    expect(table.rows[2]?.slice(0, 3)).toEqual(['North total', '', 40]);
    expect(table.merges).toContainEqual({ fromRow: 0, toRow: 0, fromColumn: 2, toColumn: 3 });
    expect(table.merges).toContainEqual({ fromRow: 2, toRow: 3, fromColumn: 0, toColumn: 0 });
  });

  it('repeats labels for CSV', () => {
    const table = toPivotExport(two, true);
    expect(table.headRows?.[0]).toEqual([
      '',
      '',
      '2025',
      '2025',
      '2026',
      '2026',
      'Grand total',
      'Grand total',
    ]);
    expect(table.rows[1]?.slice(0, 2)).toEqual(['North', 'Pen']);
  });

  it('charts the outer fields', () => {
    expect(toChartData(build())).toEqual({
      format: 'number',
      series: [
        { field: 's0', label: '2025' },
        { field: 's1', label: '2026' },
      ],
      data: [
        { category: 'North', s0: 40, s1: 5 },
        { category: 'South', s0: 0, s1: 100 },
        { category: '(Blank)', s0: 0, s1: 0 },
      ],
    });
  });
});

it('stays fast with many records', () => {
  const many = Array.from(
    { length: 100_000 },
    (_, i): Sale => ({
      region: `R${i % 40}`,
      product: `P${i % 97}`,
      date: `202${i % 6}-0${1 + (i % 9)}-15`,
      amount: i % 500,
    }),
  );
  const started = performance.now();
  const table = build(reduce({ type: 'move', id: 'date:quarter', area: 'column' }), many);
  expect(
    table.valueAt(
      { node: table.result.rows, kind: 'grand' },
      { node: table.result.columns, kind: 'grand' },
      0,
    ),
  ).toBe(many.reduce((sum, row) => sum + (row.amount ?? 0), 0));
  // Generous, to stay reliable on slow machines; it is a guard against quadratic behavior.
  expect(performance.now() - started).toBeLessThan(5000);
});
