import { BarList } from '@nasaq/charts';
import { createDetailSource } from '@nasaq/core';
import { DataGrid } from '@nasaq/grid';
import { useLoad } from '@nasaq/ui';
import { useMemo } from 'react';
import { type Customer, type Order, orderSource } from '../data/sample';
import { useText } from '../messages';
import { newOrder, orderColumns } from './orders';

/** The orders of one customer. New ones belong to that customer automatically. */
function useCustomerOrders({ name, city }: Customer) {
  return useMemo(
    () =>
      createDetailSource<Order>(
        orderSource,
        // The sample links by name; with a real API, link by the customer's id.
        { field: 'customer', op: 'eq', value: name },
        { customer: name, city },
      ),
    [name, city],
  );
}

/** Already known from the master row. */
const REPEATED = new Set(['customer', 'city']);

export function CustomerOrders({ customer }: { customer: Customer }) {
  const t = useText();
  const source = useCustomerOrders(customer);
  const columns = useMemo(
    () => orderColumns(t).filter((column) => !REPEATED.has(column.field)),
    [t],
  );
  return (
    <DataGrid
      label={`${t('orders')}: ${customer.name}`}
      source={source}
      columns={columns}
      defaultSort={[{ field: 'date', dir: 'desc' }]}
      groupPanel={false}
      findPanel={false}
      navigator={false}
      editing={{ newRow: newOrder }}
    />
  );
}

export function CustomerCategories({ customer }: { customer: Customer }) {
  const t = useText();
  const { data } = useLoad(useCustomerOrders(customer));
  const totals = new Map<string, number>();
  for (const order of data) {
    totals.set(order.category, (totals.get(order.category) ?? 0) + order.total);
  }
  return (
    <BarList
      label={t('revenueByCategory')}
      format="currency"
      data={[...totals]
        .map(([label, value]) => ({ label, value }))
        .sort((a, b) => b.value - a.value)}
    />
  );
}
