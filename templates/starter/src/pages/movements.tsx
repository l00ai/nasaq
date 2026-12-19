import { DataGrid, type DataGridHandle, type GridColumn } from '@nasaq/grid';
import { type Ref, useMemo } from 'react';
import { type Movement, movementSource } from '../data/movements';
import { type Text, useText } from '../messages';

const movementColumns = (t: Text): GridColumn<Movement>[] => [
  {
    field: 'id',
    title: t('orderId'),
    type: 'number',
    width: 110,
    summary: 'count',
    format: (value) => String(value),
  },
  { field: 'date', title: t('date'), type: 'date', width: 120 },
  { field: 'warehouse', title: t('warehouse'), minWidth: 140 },
  { field: 'product', title: t('product'), minWidth: 170 },
  { field: 'category', title: t('category'), width: 100 },
  { field: 'customer', title: t('customer'), minWidth: 160 },
  { field: 'quantity', title: t('quantityIn'), type: 'number', width: 130, summary: 'sum' },
  {
    field: 'total',
    title: t('total'),
    type: 'number',
    format: 'currency',
    width: 190,
    summary: 'sum',
  },
];

/** A hundred thousand rows that stay on the server. */
export function MovementsPage({ ref }: { ref?: Ref<DataGridHandle<Movement>> }) {
  const t = useText();
  const columns = useMemo(() => movementColumns(t), [t]);
  return (
    <DataGrid
      ref={ref}
      label={t('movements')}
      source={movementSource}
      columns={columns}
      height="100%"
      selectable
      storageKey="app.movements.grid"
    />
  );
}
