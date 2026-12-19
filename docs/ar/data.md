# البيانات

[البداية](getting-started.md) · [البيانات](data.md) · [الجدول](grid.md) · [المحوري](pivot.md) · [التقارير والمخططات](reports-and-charts.md) · [النماذج والإطار](forms-and-layout.md) · [المظهر واللغات](theming.md) · [البنية](architecture.md)

كل المكوّنات تقرأ من `DataSource`. لا تعرف هل الصفوف في الذاكرة أو على خادم، فتبديل المصدر لا يغيّر الشاشة.

<div dir="rtl">

| بياناتك                      | استخدم                                                       |
| ---------------------------- | ------------------------------------------------------------ |
| موجودة في المتصفح            | `createArraySource`                                          |
| REST API                     | `createRestSource`                                           |
| GraphQL أو SDK أو غيرهما     | `createCustomSource`                                         |
| PostgreSQL بأي عدد من الصفوف | `createRemoteSource` مع <code dir="ltr">@nasaq/server</code> |

</div>

## في الذاكرة

```ts
import { createArraySource } from '@nasaq/core';

let next = 3;
const source = createArraySource<Order>(initialOrders, {
  key: 'id',
  // يكمل الصف المضاف من الجدول.
  createRow: (values) => ({ ...values, id: next++ }) as Order,
});
```

## REST API

```ts
import { createRestSource } from '@nasaq/core';

const source = createRestSource<Order>({
  url: '/api/orders',
  key: 'id',
  // تُستدعى مع كل طلب، فيُستخدم الرمز المحدَّث دائمًا.
  headers: () => ({ Authorization: `Bearer ${getToken()}` }),
});
```

يرسل هذه الطلبات:

<div dir="rtl">

| العملية | الطلب                                                                                                        | الرد                                                  |
| ------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------- |
| قراءة   | <code dir="ltr">GET /api/orders?skip=0&amp;take=50&amp;sort=…&amp;filter=…&amp;search=…&amp;summary=…</code> | <code dir="ltr">{ data, totalCount, summary? }</code> |
| إضافة   | `POST /api/orders`                                                                                           | الصف الجديد                                           |
| تعديل   | <code dir="ltr">PATCH /api/orders/{key}</code> بالحقول المتغيّرة فقط                                          | الصف بعد التعديل                                      |
| حذف     | <code dir="ltr">DELETE /api/orders/{key}</code>                                                              | فارغ                                                  |

</div>

إن كانت واجهتك مختلفة فمرّر `serialize` و`parse`. وعند الخطأ أرجع <code dir="ltr">{ "message": "…" }</code> ليظهر النص للمستخدم.

## أي خادم آخر

```ts
import { createCustomSource } from '@nasaq/core';

const source = createCustomSource<Order>({
  key: 'id',
  // ما لا يستطيعه خادمك، فلا يعرضه الجدول.
  capabilities: { multiSort: false, compoundFilter: false },
  async load({ skip, take, sort, signal }) {
    const { rows, count } = await api.orders({ skip, take, order: sort?.[0], signal });
    return { data: rows, totalCount: count };
  },
  update: (id, changes) => api.updateOrder(id, changes),
});
```

## خادم يقوم بالعمل

عندما تكون الصفوف أكثر من أن تُرسل كلها، عرّف حقول الشاشة على الخادم مرة واحدة. بعدها تعمل الفلترة ومحرر الفلتر، والترتيب بعدة أعمدة، والتجميع، والمجاميع، وقوائم القيم، والتصدير على أي عدد من الصفوف، ولا يطلب الجدول إلا ما يظهر على الشاشة.

**1. عرّف الحقول**

```ts
import { type ResourceDefinition, sql } from '@nasaq/server';

export const invoices = (branchId: string): ResourceDefinition => ({
  from: '"Invoice" i LEFT JOIN "Customer" c ON c.id = i."customerId"',
  key: 'id',
  // يُطبَّق دائمًا مهما طلب المتصفح: هنا مكان الصلاحيات على الصفوف.
  where: [sql`i."branchId" = ${branchId}`],
  defaultSort: [{ field: 'createdAt', dir: 'desc' }],
  fields: {
    id: { sql: 'i.id', type: 'string', searchable: false },
    number: { sql: 'i.number', type: 'string' },
    customer: { sql: 'c.name', type: 'string' },
    total: { sql: 'i.total', type: 'number' },
    // للمجاميع فقط: الفاتورة الملغاة تظهر ولا تُجمع.
    liveTotal: {
      sql: `CASE WHEN i.status <> 'CANCELLED' THEN i.total END`,
      type: 'number',
      internal: true,
    },
    createdAt: { sql: 'i."createdAt"', type: 'date', storage: 'timestamp' },
  },
});
```

**2. أجب الطلبات**، بعد التحقق من الجلسة والصلاحية عندك

```ts
import { createHandler, QueryError } from '@nasaq/server';

export async function POST(request: Request): Promise<Response> {
  const user = await requireUser(request); // التحقق من الجلسة والصلاحية عندك
  const handler = createHandler(invoices(user.branchId), {
    execute: (text, values) => prisma.$queryRawUnsafe(text, ...values),
    timeZone: 'Asia/Amman', // أين يبدأ اليوم؛ الافتراضي توقيت الخادم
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

**3. استخدمه في المتصفح**

```tsx
import { createRemoteSource, httpSender } from '@nasaq/core';
import { DataGrid } from '@nasaq/grid';

const source = createRemoteSource<Invoice>({
  key: 'id',
  send: httpSender({ url: '/api/invoices/grid' }),
});

<DataGrid
  label="الفواتير"
  source={source}
  height="100%"
  columns={[
    { field: 'number', title: 'الرقم', summary: 'count' },
    { field: 'customer', title: 'العميل' },
    {
      field: 'total',
      title: 'الإجمالي',
      type: 'number',
      summary: 'sum',
      summaryField: 'liveTotal',
    },
    { field: 'createdAt', title: 'التاريخ', type: 'date' },
  ]}
/>;
```

### مفيد أن تعرف

- يسأل الجدول الخادم عمّا يدعمه كل حقل، فلا يعرض خيارًا لا يعمل.
- المتصفح يسمّي الحقول فقط. نص SQL عندك، وكل قيمة تُربط كمعامل، والحقل غير المعرّف يُرفض، ولكل طلب حدود (1000 صف و200 شرط).
- <code dir="ltr">storage</code> مهم للتواريخ التي تحمل وقتًا: `timestamp` للأعمدة التي تحمل توقيت UTC بلا منطقة كما يكتبها Prisma، و`timestamptz` لما يحمل منطقة زمنية.
- ما لا يمثّله عمود واحد، مثل طرق دفع الفاتورة: حقل `json` مع `filter` و`operators` خاصين به، و`map` لملء قيمته.
- <code dir="ltr">searchAlso</code> يجعل البحث ينظر خارج الأعمدة: باركود في جدول آخر، أو الاسم بلغة ثانية.
- <code dir="ltr">subscribe</code> في `createRemoteSource` ينقل خبر تغيير حدث في مكان آخر.
- الفلاتر الطويلة لا تتسع في الرابط، فأرسل الطلبات بـ `POST`.

قبل أن يجهز الخادم، أو في الاختبارات، أجب من الذاكرة:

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

### ما سرعته؟

قيس على PostgreSQL فيه 20 ألف صنف و50 ألف فاتورة و200 ألف سطر، على حاسوب محمول: فتح القائمة أو القفز إلى آخرها أقل من 30 مللي ثانية للاستعلام، والبحث النصي نحو نصف ثانية.

### الحدود

يدعم PostgreSQL فقط. الترتيب الأبجدي يتبع لغة قاعدة البيانات (collation). قائمة القيم تعرض أول 1000 قيمة. والجدول المحوري ما زال يحمّل كل السجلات.
