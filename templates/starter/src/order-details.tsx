import { Badge, Button, EmptyState, useFormat } from '@nasaq/ui';
import type { ReactNode } from 'react';
import { type Order, statuses } from './data/sample';
import { useText } from './messages';
import { statusTones } from './pages/orders';

export function OrderDetails({
  order,
  onShowCustomer,
}: {
  order: Order | null;
  onShowCustomer(name: string): void;
}) {
  const t = useText();
  const format = useFormat();
  if (!order) return <EmptyState icon="file" title={t('nothingSelected')} />;
  const status = statuses.find((item) => item.value === order.status);
  const lines: [string, ReactNode][] = [
    [t('date'), format.date(order.date, { dateStyle: 'long' })],
    [t('city'), order.city],
    [t('product'), order.product],
    [t('category'), order.category],
    [t('quantity'), format.number(order.quantity)],
    [t('unitPrice'), format.currency(order.unitPrice)],
    [t('discount'), format.percent(order.discount)],
  ];
  return (
    <div className="details">
      <div className="details__head">
        <h2>{order.customer}</h2>
        <p>
          {t('orderId')} {order.id}
        </p>
        <Badge tone={statusTones[order.status] ?? 'neutral'}>{status?.label}</Badge>
      </div>
      <dl>
        {lines.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
        <div className="details__total">
          <dt>{t('total')}</dt>
          <dd>{format.currency(order.total)}</dd>
        </div>
      </dl>
      <Button icon="filter" onClick={() => onShowCustomer(order.customer)}>
        {t('filterByCustomer')}
      </Button>
    </div>
  );
}
