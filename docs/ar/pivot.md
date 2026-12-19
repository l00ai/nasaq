# الجدول المحوري

[البداية](getting-started.md) · [البيانات](data.md) · [الجدول](grid.md) · [المحوري](pivot.md) · [التقارير والمخططات](reports-and-charts.md) · [النماذج والإطار](forms-and-layout.md) · [المظهر واللغات](theming.md) · [البنية](architecture.md)

![المبيعات حسب الفئة والسنة](../images/pivot-ar.png)

```tsx
import '@nasaq/pivot/styles.css';

import { PivotGrid, type PivotField } from '@nasaq/pivot';

const fields: PivotField<Order>[] = [
  { field: 'category', title: 'الفئة', area: 'row' },
  { field: 'date', title: 'السنة', interval: 'year', area: 'column' },
  { field: 'total', title: 'الإجمالي', type: 'number', format: 'currency', area: 'data' },
  { field: 'city', title: 'المدينة', area: 'filter' },
  // بلا area يبقى الحقل في قائمة الحقول.
  { field: 'customer', title: 'العميل' },
];

<PivotGrid label="تحليل المبيعات" source={orders} fields={fields} height="100%" />;
```

<div dir="rtl">

| الإجراء                         | الطريقة                                |
| ------------------------------ | -------------------------------------- |
| نقل حقل                        | اسحبه بين المناطق، أو الزر الأيمن عليه  |
| إضافة حقل                      | قائمة الحقول، من القائمة أعلى الجدول   |
| فلترة                          | زر الفلتر على الحقل                    |
| ترتيب حسب المجاميع             | الزر الأيمن على عنوان صف أو عمود        |
| تغيير نوع التجميع أو عرض النسب | الزر الأيمن على حقل البيانات            |
| رؤية السجلات خلف الخلية         | نقر مزدوج أو `Enter`، عبر `onCellOpen` |
| نسخ                            | حدد الخلايا ثم `Ctrl+C`                 |

</div>

- <code dir="ltr">interval</code> يجمّع التاريخ حسب `year` أو `quarter` أو `month` أو `yearMonth` أو `weekday`.
- أعطِ الحقل `id` إذا استخدمته مرتين، كالمجموع بجانب المتوسط.
- <code dir="ltr">onChartDataChange</code> يعطيك بيانات جاهزة لـ `CartesianChart`، كما في [analysis.tsx](../../templates/starter/src/pages/analysis.tsx).
- الحساب في المتصفح من كل السجلات المطابقة لـ `filter`. قيس 100 ألف سجل بأقل من ثانية، وما يزيد كثيرًا لخّصه في الخادم أولًا.
