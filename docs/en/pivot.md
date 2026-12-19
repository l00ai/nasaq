# Pivot grid

[Getting started](getting-started.md) · [Data](data.md) · [Grid](grid.md) · [Pivot](pivot.md) · [Reports and charts](reports-and-charts.md) · [Forms and layout](forms-and-layout.md) · [Theming and languages](theming.md) · [Architecture](architecture.md)

![Sales by category and year](../images/pivot-en.png)

```tsx
import '@nasaq/pivot/styles.css';

import { PivotGrid, type PivotField } from '@nasaq/pivot';

const fields: PivotField<Order>[] = [
  { field: 'category', title: 'Category', area: 'row' },
  { field: 'date', title: 'Year', interval: 'year', area: 'column' },
  { field: 'total', title: 'Total', type: 'number', format: 'currency', area: 'data' },
  { field: 'city', title: 'City', area: 'filter' },
  // Without an area, a field waits in the field list.
  { field: 'customer', title: 'Customer' },
];

<PivotGrid label="Sales analysis" source={orders} fields={fields} height="100%" />;
```

| Action                                  | How                                           |
| --------------------------------------- | --------------------------------------------- |
| Move a field                            | Drag it between areas, or right-click it      |
| Add a field                             | The field list, from the menu above the grid  |
| Filter                                  | The filter button on a field                  |
| Sort by totals                          | Right-click a row or column heading           |
| Change the summary, or show percentages | Right-click a data field                      |
| See the records behind a cell           | Double-click or `Enter`, through `onCellOpen` |
| Copy                                    | Select cells, then `Ctrl+C`                   |

- `interval` groups dates by `year`, `quarter`, `month`, `yearMonth` or `weekday`.
- Give a field an `id` when you use it twice, such as a sum beside an average.
- `onChartDataChange` hands you data that is ready for `CartesianChart`, as in [analysis.tsx](../../templates/starter/src/pages/analysis.tsx).
- It is computed in the browser from every record that matches `filter`. 100,000 records took under a second; summarize on the server first if you have many more.
