# Grid

[Getting started](getting-started.md) · [Data](data.md) · [Grid](grid.md) · [Pivot](pivot.md) · [Reports and charts](reports-and-charts.md) · [Forms and layout](forms-and-layout.md) · [Theming and languages](theming.md) · [Architecture](architecture.md)

![The grid, grouped by city](../images/grid-en.png)

## Columns

```ts
import type { GridColumn } from '@nasaq/grid';
import { min, required } from '@nasaq/ui';

// Outside the component, or inside useMemo: a new array makes the grid redo its work.
const columns: GridColumn<Order>[] = [
  { field: 'id', title: 'No.', type: 'number', width: 90, editable: false, summary: 'count' },
  { field: 'date', title: 'Date', type: 'date', width: 120, rules: [required()] },
  { field: 'customer', title: 'Customer', minWidth: 160 },
  {
    field: 'status',
    title: 'Status',
    width: 120,
    options: [
      { value: 'open', label: 'Open' },
      { value: 'done', label: 'Done' },
    ],
  },
  {
    field: 'total',
    title: 'Total',
    type: 'number',
    format: 'currency',
    width: 150,
    summary: 'sum',
    rules: [min(0)],
  },
];
```

- `type` is `string` (the default), `number`, `date` or `boolean`. It decides the alignment, the editor and the filters.
- `format` is a name (`currency`, `percent`, `integer`, `date`, `dateTime`) or a function. `render` draws custom content; export, search and grouping keep using the value.
- `options` turns stored codes into labels, and into a list when filtering and editing.
- `summary` is `sum`, `avg`, `min`, `max` or `count`, in the footer and in each group. `summaryField` takes it from another field.
- `editable` and the options of `editing` also accept a function of the row.
- `pinned`, `hidden`, `minWidth` and `align` do what they say.

## What people can do

| Action                  | How                                                                                |
| ----------------------- | ---------------------------------------------------------------------------------- |
| Group                   | Drag a header to the panel above, or use its menu                                  |
| Column menu             | Right-click a header                                                               |
| Filter by values        | The filter button in a header, or `Alt+↓`                                          |
| Combine conditions      | The filter editor, from the grid menu                                              |
| Search                  | `Ctrl+F`                                                                           |
| Sort by several columns | `Shift` and click                                                                  |
| Edit                    | Click a cell, press `F2`, or start typing. Leaving the row saves it, `Esc` cancels |
| Delete                  | `Ctrl+Delete`, or − in the navigator                                               |
| Change a total          | Right-click a footer cell                                                          |
| Change the order        | Drag the first column, or from the row menu, where `reordering` is set             |
| Open a detail           | `+`, or `Alt+↓` and `Alt+↑`; `Tab` goes into it                                    |
| Choose columns, export  | The menu in the corner                                                             |

## Editing

```tsx
import { DataGrid } from '@nasaq/grid';

<DataGrid
  label="Orders"
  source={orders}
  columns={orderColumns}
  editing={{
    newRow: () => ({ status: 'open' }),
    allowDelete: (order) => order.status === 'open',
    deleteMessage: (order) => `Order ${order.id} will move to the archive.`,
  }}
/>;
```

`editing` alone allows whatever the source supports. `mode: 'popup'` edits in a form instead of in place.

### Beside a form

When a row also opens in a form next to the grid, keep the click for the row:

```tsx
import { DataGrid } from '@nasaq/grid';

<DataGrid
  label="Orders"
  source={orders}
  columns={orderColumns}
  editing={{ startOn: 'doubleClick' }}
  onRowClick={(order) => openOrder(order.id)}
  focusedKey={openId} // Next and Previous buttons move the current row
  onRowsChange={(rows) => setIds(rows.map((order) => order.id))}
/>;
```

## Moving rows

For lists whose order people decide:

```tsx
import { DataGrid } from '@nasaq/grid';

<DataGrid
  label="Folders"
  source={folders}
  columns={folderColumns}
  reordering={{
    onMove: (folder, target, place) => moveFolder(folder.id, place, target.id),
    parentOf: (folder) => folder.parentId,
  }}
  rowColor={(folder) => folder.color}
/>;
```

- `onMove` saves the new place, `before` or `after` the target. The grid then reads the rows again.
- `parentOf` is for a tree listed branch by branch: a row moves among the children of its own parent, and takes its branch along. Leave it out for a plain list.
- `allowMove` is true, false or a function of the row.
- Rows can be moved while they are in their own order: not grouped, and sorted as `defaultSort` says.

## Row colors

`rowColor` gives a row any CSS color. The grid mixes a little of it into its own background, so text stays readable in the light and the dark theme.

## Master-detail

![A customer opened to their orders](../images/detail-en.png)

```tsx
import { createDetailSource } from '@nasaq/core';
import { DataGrid, type DetailOptions } from '@nasaq/grid';
import { useMemo } from 'react';

function CustomerOrders({ customer }: { customer: Customer }) {
  // The filter limits the rows; the defaults fill the foreign key of new ones.
  const source = useMemo(
    () =>
      createDetailSource(
        orders,
        { field: 'customerId', op: 'eq', value: customer.id },
        { customerId: customer.id },
      ),
    [customer.id],
  );
  return (
    <DataGrid
      label="Orders"
      source={source}
      columns={orderColumns}
      groupPanel={false}
      findPanel={false}
      navigator={false}
      editing
    />
  );
}

const detail: DetailOptions<Customer> = {
  views: [
    {
      id: 'orders',
      title: 'Orders',
      render: (customer) => <CustomerOrders customer={customer} />,
    },
  ],
};

<DataGrid label="Customers" source={customers} columns={customerColumns} detail={detail} />;
```

Several `views` become tabs, and a view can hold a chart or a form instead of a grid. `isExpandable` hides the button of rows with nothing to show, `single` keeps one open at a time, and `maxHeight` limits the height (350 pixels by default).

## Pages or continuous scrolling

Without `pageSize` the rows scroll continuously and only the visible ones are drawn. A source made with `createRemoteSource` also fetches them as they come into view. Any other source loads every matching row, so give large ones a `pageSize`.

`height` takes any CSS height. `"100%"` fills a panel, and `"auto"` grows with the rows.

## Remembering what people chose

- `storageKey` keeps the columns, sorting, grouping and filters in this browser.
- `initialState` and `onStateChange` let you keep them anywhere else: in the address, or in your database per person. The state is plain data.

## Commands from outside

```tsx
import { DataGrid, type DataGridHandle } from '@nasaq/grid';
import { Button } from '@nasaq/ui';
import { useRef } from 'react';

function Orders() {
  const grid = useRef<DataGridHandle<Order>>(null);
  return (
    <>
      <Button onClick={() => grid.current?.exportTo('xlsx')}>Excel</Button>
      <Button onClick={() => grid.current?.showFilterEditor()}>Filter</Button>
      <DataGrid ref={grid} label="Orders" source={orders} columns={orderColumns} />
    </>
  );
}
```

## Limits

- Export covers the grid's own rows, not their details.
- With a source that is not remote, grouping and value lists are computed in the browser from every matching row. Turn grouping off with `groupable={false}` if that is too many.
