import { BarList, CartesianChart, DonutChart, KpiTile } from '@nasaq/charts';
import { toDate } from '@nasaq/core';
import { Card, FieldShell, Select, useFormat, useLoad } from '@nasaq/ui';
import { useMemo, useState } from 'react';
import { type Order, orderSource } from '../data/sample';
import { useText } from '../messages';

const DAY = 86_400_000;

const sum = (orders: Order[]) => orders.reduce((total, order) => total + order.total, 0);

function totalsBy(orders: Order[], field: 'category' | 'customer') {
  const totals = new Map<string, number>();
  for (const order of orders) {
    totals.set(order[field], (totals.get(order[field]) ?? 0) + order.total);
  }
  return [...totals].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
}

function byMonth(orders: Order[]) {
  const months = new Map<
    string,
    { month: string; revenue: number; delivered: number; cancelled: number }
  >();
  for (const order of orders) {
    const month = order.date.slice(0, 7);
    const entry = months.get(month) ?? { month, revenue: 0, delivered: 0, cancelled: 0 };
    if (order.status === 'cancelled') entry.cancelled++;
    else entry.revenue += order.total;
    if (order.status === 'delivered') entry.delivered++;
    months.set(month, entry);
  }
  return [...months.values()].sort((a, b) => a.month.localeCompare(b.month));
}

/** Fractional change, or nothing when there is no earlier period to compare with. */
const change = (now: number, before: number) => (before > 0 ? { delta: now / before - 1 } : {});

export function DashboardPage() {
  const t = useText();
  const format = useFormat();
  const { data } = useLoad(orderSource);
  const [days, setDays] = useState(90);

  const view = useMemo(() => {
    // Measured from the latest order, so the sample stays meaningful whenever it is opened.
    const latest = Math.max(...data.map((order) => toDate(order.date)?.getTime() ?? 0));
    const within = (from: number, to: number) =>
      data.filter((order) => {
        const age = (latest - (toDate(order.date)?.getTime() ?? 0)) / DAY;
        return age >= from && age < to;
      });
    const current = within(0, days);
    const previous = within(days, days * 2);
    const kept = (orders: Order[]) => orders.filter((order) => order.status !== 'cancelled');
    return {
      current: kept(current),
      previous: kept(previous),
      cancelledRate: current.length ? 1 - kept(current).length / current.length : 0,
      previousCancelledRate: previous.length ? 1 - kept(previous).length / previous.length : 0,
      months: byMonth(current),
    };
  }, [data, days]);

  const { current, previous, months } = view;
  const revenue = sum(current);
  const previousRevenue = sum(previous);
  const average = current.length ? revenue / current.length : 0;
  const previousAverage = previous.length ? previousRevenue / previous.length : 0;
  const monthLabel = (value: unknown) =>
    format.date(`${value}-01`, { month: 'short', year: '2-digit' });
  const deltaLabel = previous.length > 0 ? t('versusPrevious') : undefined;

  return (
    <div className="page">
      <div className="filters">
        <FieldShell label={t('period')}>
          {({ id }) => (
            <Select
              id={id}
              value={days}
              onValueChange={(value) => value && setDays(value)}
              options={[
                { value: 30, label: t('last30') },
                { value: 90, label: t('last90') },
                { value: 365, label: t('last365') },
              ]}
            />
          )}
        </FieldShell>
      </div>
      <div className="tiles">
        <KpiTile
          label={t('revenue')}
          value={revenue}
          format="currency"
          trend={months.map((item) => item.revenue)}
          deltaLabel={deltaLabel}
          {...change(revenue, previousRevenue)}
        />
        <KpiTile
          label={t('orderCount')}
          value={current.length}
          deltaLabel={deltaLabel}
          {...change(current.length, previous.length)}
        />
        <KpiTile
          label={t('averageOrder')}
          value={average}
          format="currency"
          deltaLabel={deltaLabel}
          {...change(average, previousAverage)}
        />
        <KpiTile
          label={t('cancelled')}
          value={view.cancelledRate}
          format="percent"
          upIsGood={false}
          deltaLabel={deltaLabel}
          {...change(view.cancelledRate, view.previousCancelledRate)}
        />
      </div>
      <div className="charts">
        <Card title={t('revenueByMonth')}>
          <CartesianChart
            label={t('revenueByMonth')}
            data={months}
            category="month"
            categoryLabel={monthLabel}
            format="currency"
            series={[{ field: 'revenue', label: t('revenue') }]}
          />
        </Card>
        <Card title={t('revenueByCategory')}>
          <DonutChart
            label={t('revenueByCategory')}
            format="currency"
            data={totalsBy(current, 'category')}
            height={200}
          />
        </Card>
        <Card title={t('statusByMonth')}>
          <CartesianChart
            label={t('statusByMonth')}
            data={months}
            category="month"
            categoryLabel={monthLabel}
            series={[
              { field: 'delivered', label: t('delivered'), type: 'line' },
              { field: 'cancelled', label: t('cancelledShort'), type: 'line' },
            ]}
          />
        </Card>
        <Card title={t('topCustomers')}>
          <BarList
            label={t('topCustomers')}
            format="currency"
            data={totalsBy(current, 'customer').slice(0, 8)}
          />
        </Card>
      </div>
    </div>
  );
}
