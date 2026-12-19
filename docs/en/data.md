# Data

[Getting started](getting-started.md) · [Data](data.md) · [Grid](grid.md) · [Pivot](pivot.md) · [Reports and charts](reports-and-charts.md) · [Forms and layout](forms-and-layout.md) · [Theming and languages](theming.md) · [Architecture](architecture.md)

Every component reads from a `DataSource`. It does not know whether the rows are in memory or on a server, so changing the source never changes the screen.

| Your data                      | Use                                       |
| ------------------------------ | ----------------------------------------- |
| Already in the browser         | `createArraySource`                       |
| A REST API                     | `createRestSource`                        |
| GraphQL, an SDK, anything else | `createCustomSource`                      |
| PostgreSQL, any number of rows | `createRemoteSource` with `@nasaq/server` |

## In memory

```ts
import { createArraySource } from '@nasaq/core';

let next = 3;
const source = createArraySource<Order>(initialOrders, {
  key: 'id',
  // Completes a row added in the grid.
  createRow: (values) => ({ ...values, id: next++ }) as Order,
});
```

## A REST API

```ts
import { createRestSource } from '@nasaq/core';

const source = createRestSource<Order>({
  url: '/api/orders',
  key: 'id',
  // Called for every request, so a refreshed token is always picked up.
  headers: () => ({ Authorization: `Bearer ${getToken()}` }),
});
```

It sends these requests:

| Operation | Request                                                             | Answer                           |
| --------- | ------------------------------------------------------------------- | -------------------------------- |
| Read      | `GET /api/orders?skip=0&take=50&sort=…&filter=…&search=…&summary=…` | `{ data, totalCount, summary? }` |
| Add       | `POST /api/orders`                                                  | The new row                      |
| Change    | `PATCH /api/orders/{key}` with the changed fields only              | The row after the change         |
| Delete    | `DELETE /api/orders/{key}`                                          | Nothing                          |

Pass `serialize` and `parse` if your API looks different. On an error, answer `{ "message": "…" }` and the person sees that text.

## Any other backend

```ts
import { createCustomSource } from '@nasaq/core';

const source = createCustomSource<Order>({
  key: 'id',
  // What the backend cannot do; the grid then does not offer it.
  capabilities: { multiSort: false, compoundFilter: false },
  async load({ skip, take, sort, signal }) {
    const { rows, count } = await api.orders({ skip, take, order: sort?.[0], signal });
    return { data: rows, totalCount: count };
  },
  update: (id, changes) => api.updateOrder(id, changes),
});
```

## A server that does the work

When there are more rows than you want to send, describe the fields of a screen once on the server. Filtering, the filter editor, sorting by several columns, grouping, totals, value lists and export then work on any number of rows, and the grid asks only for what is on screen.

**1. Describe the fields**

```ts
import { type ResourceDefinition, sql } from '@nasaq/server';

export const invoices = (branchId: string): ResourceDefinition => ({
  from: '"Invoice" i LEFT JOIN "Customer" c ON c.id = i."customerId"',
  key: 'id',
  // Always applied, whatever the browser asks for: permissions on rows belong here.
  where: [sql`i."branchId" = ${branchId}`],
  defaultSort: [{ field: 'createdAt', dir: 'desc' }],
  fields: {
    id: { sql: 'i.id', type: 'string', searchable: false },
    number: { sql: 'i.number', type: 'string' },
    customer: { sql: 'c.name', type: 'string' },
    total: { sql: 'i.total', type: 'number' },
    // For totals only: a cancelled invoice is listed but not added up.
    liveTotal: {
      sql: `CASE WHEN i.status <> 'CANCELLED' THEN i.total END`,
      type: 'number',
      internal: true,
    },
    createdAt: { sql: 'i."createdAt"', type: 'date', storage: 'timestamp' },
  },
});
```

**2. Answer the requests**, after your own session and permission checks

```ts
import { createHandler, QueryError } from '@nasaq/server';

export async function POST(request: Request): Promise<Response> {
  const user = await requireUser(request); // your own session and permission checks
  const handler = createHandler(invoices(user.branchId), {
    execute: (text, values) => prisma.$queryRawUnsafe(text, ...values),
    timeZone: 'Asia/Amman', // where a day begins; the server's own zone by default
  });
  try {
    return Response.json(await handler.handle(await request.json()));
  } catch (error) {
    if (error instanceof QueryError) {
      return Response.json({ message: error.message }, { status: error.status });
    }
    throw error;
  }
}
```

**3. Use it in the browser**

```tsx
import { createRemoteSource, httpSender } from '@nasaq/core';
import { DataGrid } from '@nasaq/grid';

const source = createRemoteSource<Invoice>({
  key: 'id',
  send: httpSender({ url: '/api/invoices/grid' }),
});

<DataGrid
  label="Invoices"
  source={source}
  height="100%"
  columns={[
    { field: 'number', title: 'No.', summary: 'count' },
    { field: 'customer', title: 'Customer' },
    { field: 'total', title: 'Total', type: 'number', summary: 'sum', summaryField: 'liveTotal' },
    { field: 'createdAt', title: 'Date', type: 'date' },
  ]}
/>;
```

### Good to know

- The grid asks the server what each field supports, so it never offers something that does not work.
- The browser only ever names fields. The SQL is yours, every value is bound as a parameter, an unknown field is refused, and each request is limited (1,000 rows, 200 conditions).
- `storage` matters for dates that carry a time: `timestamp` for columns without a zone that hold UTC, as Prisma writes them, and `timestamptz` for those with one.
- For something that is not a single column, such as the payment methods of an invoice, use a `json` field with its own `filter` and `operators`, and fill it in with `map`.
- `searchAlso` lets the search box look outside the columns: a barcode in another table, the name in another language.
- `subscribe` on `createRemoteSource` passes on news of changes made elsewhere.
- Long filters do not fit in a URL, so send the requests with `POST`.

Before the server exists, or in tests, answer from memory:

```ts
import { createMemoryServer, createRemoteSource } from '@nasaq/core';

const source = createRemoteSource<Order>({
  key: 'id',
  send: createMemoryServer(initialOrders, {
    id: 'number',
    date: 'date',
    customer: 'string',
    total: 'number',
  }),
});
```

### How fast is it?

Measured on PostgreSQL with 20,000 items, 50,000 invoices and 200,000 invoice lines on a laptop: opening a list or jumping to its end took under 30 ms per query, and a text search about half a second.

### Limits

PostgreSQL only. Text is ordered by the database's collation. A value list shows the first 1,000 values. The pivot grid still loads every record.
