import { createArraySource } from '@nasaq/core';
import { NasaqProvider } from '@nasaq/ui';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type PivotField, PivotGrid, type PivotGridHandle, type PivotGridProps } from '.';

interface Sale {
  id: number;
  region: string;
  product: string;
  year: number;
  amount: number;
}

const sales: Sale[] = [
  { id: 1, region: 'North', product: 'Pen', year: 2025, amount: 10 },
  { id: 2, region: 'North', product: 'Ink', year: 2026, amount: 30 },
  { id: 3, region: 'South', product: 'Pen', year: 2026, amount: 100 },
];
const fields: PivotField<Sale>[] = [
  { field: 'region', title: 'Region', area: 'row' },
  { field: 'product', title: 'Product' },
  { field: 'year', title: 'Year', area: 'column' },
  { field: 'amount', title: 'Amount', type: 'number', area: 'data' },
];

async function setup(props: Partial<PivotGridProps<Sale>> = {}) {
  const ref = createRef<PivotGridHandle>();
  const source = createArraySource(sales, { key: 'id' });
  const user = userEvent.setup();
  render(
    <NasaqProvider defaults={{ locale: 'en', theme: 'light' }}>
      <PivotGrid<Sale> ref={ref} label="Sales" source={source} fields={fields} {...props} />
    </NasaqProvider>,
  );
  await screen.findByText('3 records');
  return { ref, source, user };
}

const rows = () =>
  within(screen.getByRole('grid'))
    .getAllByRole('row')
    .map((row) => [...row.querySelectorAll('[data-cell]')].map((cell) => cell.textContent));
const rowNames = () => screen.getAllByRole('rowheader').map((header) => header.textContent);

beforeEach(() => localStorage.clear());

describe('PivotGrid', () => {
  it('shows summaries with totals, and follows changes in the source', async () => {
    const { source } = await setup();
    expect(rowNames()).toEqual(['North', 'South', 'Grand total']);
    expect(rows()).toEqual([
      ['10', '30', '40'],
      ['', '100', '100'],
      ['10', '130', '140'],
    ]);
    await act(async () => source.update?.(1, { amount: 11 }));
    await waitFor(() => expect(rows()[2]).toEqual(['11', '130', '141']));
  });

  it('adds a field from the list and collapses its group', async () => {
    const { user, ref } = await setup({ fieldList: true });
    await user.click(screen.getByRole('checkbox', { name: 'Product' }));
    expect(rowNames()).toEqual([
      'North',
      'Ink',
      'Pen',
      'North total',
      'South',
      'Pen',
      'Grand total',
    ]);
    await user.click(screen.getByLabelText('Collapse: North'));
    expect(rowNames()).toEqual(['North', 'South', 'Pen', 'Grand total']);
    act(() => ref.current?.expandAll());
    act(() => ref.current?.toggle('rowTotals'));
    expect(rowNames()).not.toContain('North total');
  });

  it('filters values and clears the filter', async () => {
    const { user } = await setup();
    await user.click(screen.getByLabelText('Filter Region'));
    await user.click(screen.getByRole('checkbox', { name: /North/ }));
    expect(rowNames()).toEqual(['South']);
    expect(screen.getByText('1 records')).toBeTruthy();
    await user.click(screen.getByText('Clear filter'));
    expect(rowNames()).toHaveLength(3);
  });

  it('sorts rows by a column from its menu', async () => {
    const { user } = await setup();
    fireEvent.contextMenu(screen.getByRole('columnheader', { name: 'Grand total' }), {
      clientX: 5,
      clientY: 5,
    });
    await user.click(screen.getByText('Sort “Region” by this column'));
    expect(rowNames()).toEqual(['South', 'North', 'Grand total']);
  });

  it('changes the summary and shows shares', async () => {
    const { user } = await setup();
    const header = document.querySelector('[data-pivot-field="amount"]') as HTMLElement;
    fireEvent.contextMenu(header, { clientX: 5, clientY: 5 });
    await user.click(screen.getByRole('menuitemcheckbox', { name: 'Count' }));
    expect(rows()[2]).toEqual(['1', '2', '3']);
    fireEvent.contextMenu(header, { clientX: 5, clientY: 5 });
    await user.click(screen.getByRole('menuitemcheckbox', { name: '% of grand total' }));
    expect(rows()[2]).toEqual(['33.3%', '66.7%', '100%']);
  });

  it('opens the records behind a cell from the keyboard', async () => {
    const onCellOpen = vi.fn();
    const { user } = await setup({ onCellOpen });
    act(() => screen.getByRole('grid').focus());
    await user.keyboard('{ArrowRight}{Enter}');
    expect(onCellOpen).toHaveBeenCalledWith({
      row: ['North'],
      column: ['2026'],
      data: 'Amount',
      value: 30,
      records: [sales[1]],
    });
  });

  it('remembers the layout and can return to the original', async () => {
    const { ref } = await setup({ storageKey: 'pivot' });
    act(() => ref.current?.swapAxes());
    expect(rowNames()).toEqual(['2025', '2026', 'Grand total']);
    expect(JSON.parse(localStorage.getItem('pivot') ?? '').areas.row).toEqual(['year']);
    act(() => ref.current?.reset());
    expect(rowNames()).toEqual(['North', 'South', 'Grand total']);
  });
});
