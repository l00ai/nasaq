# Reports and charts

[Getting started](getting-started.md) · [Data](data.md) · [Grid](grid.md) · [Pivot](pivot.md) · [Reports and charts](reports-and-charts.md) · [Forms and layout](forms-and-layout.md) · [Theming and languages](theming.md) · [Architecture](architecture.md)

## Printable reports

![A report on A4 pages](../images/report-en.png)

```tsx
import '@nasaq/reports/styles.css';

import { type ReportColumn, ReportViewer } from '@nasaq/reports';

const reportColumns: ReportColumn<Order>[] = [
  { field: 'date', title: 'Date', type: 'date' },
  { field: 'customer', title: 'Customer', width: 2 },
  { field: 'total', title: 'Total', type: 'number', format: 'currency', summary: 'sum' },
];

<ReportViewer
  title="Sales"
  data={initialOrders}
  columns={reportColumns}
  groupBy={['category']}
  orientation="landscape"
  parameters={[{ label: 'Period', value: '2026' }]}
/>;
```

The preview shows real A4 pages and prints page for page the same. Each field in `groupBy` starts a level with totals of its own. `brand` and `footer` take your logo and text.

## Charts

```tsx
import '@nasaq/charts/styles.css';

import { BarList, CartesianChart, DonutChart, KpiTile } from '@nasaq/charts';

<>
  <KpiTile label="Sales" value={18250} format="currency" delta={0.12} trend={[12, 15, 14, 18]} />
  <CartesianChart
    label="Sales by month"
    data={months}
    category="month"
    series={[
      { field: 'sales', label: 'Sales', type: 'bar' },
      { field: 'target', label: 'Target', type: 'line' },
    ]}
    format="currency"
  />
  <DonutChart label="By city" data={[{ label: 'Amman', value: 60 }]} />
  <BarList label="Top products" data={[{ label: 'Printer', value: 42 }]} />
</>;
```

- Colors follow a fixed order that stays distinguishable for people with color blindness, in light and dark. `color` pins a series to one, so that hiding another never repaints it.
- Every chart can also be shown as a table.
- `KpiTile` takes `upIsGood={false}` where a rise is bad news, such as costs.
