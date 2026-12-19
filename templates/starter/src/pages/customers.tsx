import { DataGrid, type DataGridHandle, type DetailOptions, type GridColumn } from '@nasaq/grid';
import { email, min, required } from '@nasaq/ui';
import { type Ref, useMemo } from 'react';
import { type Customer, cities, customerSource, segments } from '../data/sample';
import { type Text, useText } from '../messages';
import { CustomerCategories, CustomerOrders } from './customer-details';

const customerColumns = (t: Text): GridColumn<Customer>[] => [
  { field: 'name', title: t('name'), minWidth: 180, summary: 'count', rules: [required()] },
  {
    field: 'city',
    title: t('city'),
    width: 110,
    options: cities.map((city) => ({ value: city, label: city })),
    rules: [required()],
  },
  { field: 'segment', title: t('segment'), width: 110, options: segments },
  {
    field: 'email',
    title: t('email'),
    minWidth: 180,
    rules: [email()],
    render: ({ text }) => <a href={`mailto:${text}`}>{text}</a>,
  },
  {
    field: 'phone',
    title: t('phone'),
    width: 120,
    // Spaces would otherwise reverse the parts of a number inside Arabic text.
    render: ({ text }) => <bdi dir="ltr">{text}</bdi>,
  },
  {
    field: 'creditLimit',
    title: t('creditLimit'),
    type: 'number',
    format: 'currency',
    width: 170,
    summary: 'sum',
    rules: [min(0)],
  },
  { field: 'since', title: t('since'), type: 'date', width: 120 },
  { field: 'active', title: t('active'), type: 'boolean', width: 80 },
];

/** Edits in a form instead of in place: set `mode: 'popup'`. */
export function CustomersPage({ ref }: { ref?: Ref<DataGridHandle<Customer>> }) {
  const t = useText();
  const columns = useMemo(() => customerColumns(t), [t]);
  // Master-detail: each customer opens to their orders and a summary, as tabs.
  const detail = useMemo<DetailOptions<Customer>>(
    () => ({
      views: [
        {
          id: 'orders',
          title: t('orders'),
          render: (customer) => <CustomerOrders customer={customer} />,
        },
        {
          id: 'categories',
          title: t('revenueByCategory'),
          render: (customer) => <CustomerCategories customer={customer} />,
        },
      ],
    }),
    [t],
  );
  return (
    <DataGrid
      ref={ref}
      label={t('customers')}
      source={customerSource}
      columns={columns}
      height="100%"
      storageKey="app.customers.grid"
      detail={detail}
      editing={{ mode: 'popup', newRow: () => ({ segment: 'retail', active: true }) }}
    />
  );
}
