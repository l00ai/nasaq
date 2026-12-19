import { type ReportColumn, ReportViewer } from '@nasaq/reports';
import { useMemo } from 'react';
import { type Order, statuses } from '../data/sample';
import { useText } from '../messages';

const groupBy = ['category'];
const sort = [{ field: 'date', dir: 'asc' as const }];

export function SalesReportPage({ orders, scope }: { orders: Order[]; scope: string }) {
  const t = useText();
  const columns = useMemo<ReportColumn<Order>[]>(
    () => [
      { field: 'id', title: t('orderId'), width: 0.8 },
      { field: 'date', title: t('date'), type: 'date' },
      { field: 'customer', title: t('customer'), width: 1.6 },
      { field: 'product', title: t('product'), width: 1.8 },
      { field: 'category', title: t('category'), width: 0.8 },
      { field: 'status', title: t('status'), options: statuses, width: 0.9 },
      { field: 'quantity', title: t('quantity'), type: 'number', width: 0.7, summary: 'sum' },
      {
        field: 'total',
        title: t('total'),
        type: 'number',
        format: 'currency',
        width: 1.3,
        summary: 'sum',
      },
    ],
    [t],
  );
  return (
    <ReportViewer
      title={t('report')}
      data={orders}
      columns={columns}
      groupBy={groupBy}
      sort={sort}
      orientation="landscape"
      brand={<strong>{t('title')}</strong>}
      parameters={[{ label: t('source'), value: scope }]}
    />
  );
}
