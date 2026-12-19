# التقارير والمخططات

[البداية](getting-started.md) · [البيانات](data.md) · [الجدول](grid.md) · [المحوري](pivot.md) · [التقارير والمخططات](reports-and-charts.md) · [النماذج والإطار](forms-and-layout.md) · [المظهر واللغات](theming.md) · [البنية](architecture.md)

## تقارير للطباعة

![تقرير على صفحات A4](../images/report-ar.png)

```tsx
import '@nasaq/reports/styles.css';

import { type ReportColumn, ReportViewer } from '@nasaq/reports';

const reportColumns: ReportColumn<Order>[] = [
  { field: 'date', title: 'التاريخ', type: 'date' },
  { field: 'customer', title: 'العميل', width: 2 },
  { field: 'total', title: 'الإجمالي', type: 'number', format: 'currency', summary: 'sum' },
];

<ReportViewer
  title="المبيعات"
  data={initialOrders}
  columns={reportColumns}
  groupBy={['category']}
  orientation="landscape"
  parameters={[{ label: 'الفترة', value: '2026' }]}
/>;
```

المعاينة صفحات A4 حقيقية، وتُطبع مطابقة صفحة بصفحة. كل حقل في `groupBy` يبدأ مستوى له مجاميعه. و`brand` و`footer` لشعارك ونصك.

## المخططات

```tsx
import '@nasaq/charts/styles.css';

import { BarList, CartesianChart, DonutChart, KpiTile } from '@nasaq/charts';

<>
  <KpiTile label="المبيعات" value={18250} format="currency" delta={0.12} trend={[12, 15, 14, 18]} />
  <CartesianChart
    label="المبيعات حسب الشهر"
    data={months}
    category="month"
    series={[
      { field: 'sales', label: 'المبيعات', type: 'bar' },
      { field: 'target', label: 'الهدف', type: 'line' },
    ]}
    format="currency"
  />
  <DonutChart label="حسب المدينة" data={[{ label: 'عمّان', value: 60 }]} />
  <BarList label="الأكثر مبيعًا" data={[{ label: 'طابعة', value: 42 }]} />
</>;
```

- الألوان بترتيب ثابت يبقى متمايزًا لمن لديهم عمى ألوان، في الوضعين الفاتح والداكن. و`color` يثبّت لون السلسلة، فلا يتغيّر عند إخفاء غيرها.
- كل مخطط يمكن عرضه كجدول.
- مرّر <code dir="ltr">upIsGood={false}</code> إلى `KpiTile` حين يكون الارتفاع خبرًا سيئًا، كالتكاليف.
