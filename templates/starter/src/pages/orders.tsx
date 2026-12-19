import { DataGrid, type DataGridHandle, type GridColumn } from '@nasaq/grid';
import { Badge, max, min, required, type Tone } from '@nasaq/ui';
import { type Ref, useMemo } from 'react';
import { customers, type Order, orderSource, statuses } from '../data/sample';
import { type Text, useText } from '../messages';

export const statusTones: Record<string, Tone> = {
  draft: 'neutral',
  confirmed: 'accent',
  shipped: 'warning',
  delivered: 'success',
  cancelled: 'danger',
};

export const orderColumns = (t: Text): GridColumn<Order>[] => [
  {
    field: 'id',
    title: t('orderId'),
    type: 'number',
    width: 96,
    editable: false,
    summary: 'count',
    // An identifier, not a quantity: no thousands separator.
    format: (value) => String(value),
  },
  { field: 'date', title: t('date'), type: 'date', width: 120, rules: [required()] },
  {
    field: 'customer',
    title: t('customer'),
    minWidth: 160,
    options: customers.map(({ name }) => ({ value: name, label: name })),
    rules: [required()],
  },
  { field: 'city', title: t('city'), width: 90 },
  { field: 'product', title: t('product'), minWidth: 170, rules: [required()] },
  { field: 'category', title: t('category'), width: 90 },
  {
    field: 'quantity',
    title: t('quantity'),
    type: 'number',
    width: 130,
    summary: 'sum',
    rules: [required(), min(1), max(1000)],
  },
  {
    field: 'unitPrice',
    title: t('unitPrice'),
    type: 'number',
    format: 'currency',
    width: 100,
    rules: [required(), min(0)],
  },
  {
    field: 'discount',
    title: t('discount'),
    type: 'number',
    format: 'percent',
    width: 120,
    summary: 'avg',
    rules: [min(0), max(1)],
  },
  {
    field: 'total',
    title: t('total'),
    type: 'number',
    format: 'currency',
    width: 180,
    editable: false,
    summary: 'sum',
  },
  {
    field: 'status',
    title: t('status'),
    width: 110,
    options: statuses,
    render: ({ text, row }) => <Badge tone={statusTones[row.status] ?? 'neutral'}>{text}</Badge>,
  },
  { field: 'paid', title: t('paid'), type: 'boolean', width: 70 },
];

export const newOrder = (): Partial<Order> => ({
  date: new Date().toLocaleDateString('sv'),
  quantity: 1,
  discount: 0,
  status: 'draft',
  paid: false,
});

export interface OrdersPageProps {
  ref?: Ref<DataGridHandle<Order>>;
  onFocusedRowChange?(order: Order | null): void;
}

export function OrdersPage(props: OrdersPageProps) {
  const t = useText();
  // A new array on each render would make the grid redo its work, so it is memoized.
  const columns = useMemo(() => orderColumns(t), [t]);
  return (
    <DataGrid
      {...props}
      label={t('orders')}
      source={orderSource}
      columns={columns}
      height="100%"
      selectable
      storageKey="app.orders.grid"
      editing={{
        newRow: newOrder,
      }}
    />
  );
}
