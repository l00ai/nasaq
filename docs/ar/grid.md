# الجدول

[البداية](getting-started.md) · [البيانات](data.md) · [الجدول](grid.md) · [المحوري](pivot.md) · [التقارير والمخططات](reports-and-charts.md) · [النماذج والإطار](forms-and-layout.md) · [المظهر واللغات](theming.md) · [البنية](architecture.md)

![الجدول مجمّعًا حسب المدينة](../images/grid-ar.png)

## الأعمدة

```ts
import type { GridColumn } from '@nasaq/grid';
import { min, required } from '@nasaq/ui';

// خارج المكوّن أو داخل useMemo: مصفوفة جديدة تجعل الجدول يعيد عمله.
const columns: GridColumn<Order>[] = [
  { field: 'id', title: 'الرقم', type: 'number', width: 90, editable: false, summary: 'count' },
  { field: 'date', title: 'التاريخ', type: 'date', width: 120, rules: [required()] },
  { field: 'customer', title: 'العميل', minWidth: 160 },
  {
    field: 'status',
    title: 'الحالة',
    width: 120,
    options: [
      { value: 'open', label: 'مفتوح' },
      { value: 'done', label: 'منجز' },
    ],
  },
  {
    field: 'total',
    title: 'الإجمالي',
    type: 'number',
    format: 'currency',
    width: 150,
    summary: 'sum',
    rules: [min(0)],
  },
];
```

- <code dir="ltr">type</code> هو `string` (الافتراضي) أو `number` أو `date` أو `boolean`، ويحدد المحاذاة والمحرّر والفلاتر.
- <code dir="ltr">format</code> اسم جاهز (`currency` و`percent` و`integer` و`date` و`dateTime`) أو دالة. و`render` يرسم محتوى خاصًا، بينما يبقى التصدير والبحث والتجميع على القيمة.
- <code dir="ltr">options</code> يحوّل الرموز المخزّنة إلى أسماء، وإلى قائمة عند الفلترة والتعديل.
- <code dir="ltr">summary</code> هو `sum` أو `avg` أو `min` أو `max` أو `count`، في التذييل وفي كل مجموعة. و`summaryField` يأخذه من حقل آخر.
- <code dir="ltr">editable</code> وخيارات `editing` تقبل أيضًا دالة على الصف.
- <code dir="ltr">pinned</code> للتثبيت، و`hidden` للإخفاء، و`minWidth` و`align` للعرض والمحاذاة.

## ما يستطيعه المستخدم

<div dir="rtl">

| الإجراء                 | الطريقة                                                                                                         |
| ---------------------- | --------------------------------------------------------------------------------------------------------------- |
| تجميع                  | اسحب عنوان العمود إلى اللوحة العلوية، أو من قائمته                                                              |
| قائمة العمود           | الزر الأيمن على العنوان                                                                                          |
| فلترة بالقيم           | زر الفلتر في العنوان، أو <code dir="ltr">Alt+↓</code>                                                           |
| جمع عدة شروط           | محرر الفلتر، من قائمة الجدول                                                                                    |
| بحث                    | `Ctrl+F`                                                                                                        |
| ترتيب بعدة أعمدة       | `Shift` مع النقر                                                                                                |
| تعديل                  | انقر الخلية، أو `F2`، أو ابدأ الكتابة. مغادرة الصف تحفظه، و`Esc` يلغي                                           |
| حذف                    | `Ctrl+Delete`، أو زر − في شريط التنقل                                                                           |
| تغيير المجموع          | الزر الأيمن على خلية التذييل                                                                                     |
| تغيير ترتيب الصفوف     | اسحب العمود الأول، أو من قائمة الصف، عندما تكون `reordering` مفعّلة                                               |
| فتح التفاصيل           | زر <code dir="ltr">+</code>، أو <code dir="ltr">Alt+↓</code> و<code dir="ltr">Alt+↑</code>، و`Tab` للدخول إليها |
| اختيار الأعمدة والتصدير | القائمة في زاوية الجدول                                                                                         |

</div>

## التعديل

```tsx
import { DataGrid } from '@nasaq/grid';

<DataGrid
  label="الطلبات"
  source={orders}
  columns={orderColumns}
  editing={{
    newRow: () => ({ status: 'open' }),
    allowDelete: (order) => order.status === 'open',
    deleteMessage: (order) => `سيُنقل الطلب ${order.id} إلى الأرشيف.`,
  }}
/>;
```

<code dir="ltr">editing</code> وحدها تسمح بكل ما يدعمه المصدر. و<code dir="ltr">mode: 'popup'</code> يعدّل في نموذج بدل الخلايا.

### بجانب نموذج

عندما يفتح الصف أيضًا في نموذج بجانب الجدول، اترك النقرة للصف:

```tsx
import { DataGrid } from '@nasaq/grid';

<DataGrid
  label="الطلبات"
  source={orders}
  columns={orderColumns}
  editing={{ startOn: 'doubleClick' }}
  onRowClick={(order) => openOrder(order.id)}
  focusedKey={openId} // أزرار «التالي» و«السابق» تحرّك الصف الحالي
  onRowsChange={(rows) => setIds(rows.map((order) => order.id))}
/>;
```

## نقل الصفوف

للقوائم التي يقرر المستخدم ترتيبها:

```tsx
import { DataGrid } from '@nasaq/grid';

<DataGrid
  label="المجلدات"
  source={folders}
  columns={folderColumns}
  reordering={{
    onMove: (folder, target, place) => moveFolder(folder.id, place, target.id),
    parentOf: (folder) => folder.parentId,
  }}
  rowColor={(folder) => folder.color}
/>;
```

- <code dir="ltr">onMove</code> يحفظ الموضع الجديد، `before` أو `after` الصف الهدف، ثم يعيد الجدول قراءة الصفوف.
- <code dir="ltr">parentOf</code> لشجرة مكتوبة فرعًا بعد فرع: ينتقل الصف بين أبناء أبيه، وينتقل فرعه معه. اتركه في القائمة العادية.
- <code dir="ltr">allowMove</code> هو `true` أو `false` أو دالة على الصف.
- النقل متاح ما دامت الصفوف بترتيبها الأصلي: بلا تجميع، ومرتبة كما يقول `defaultSort`.

## ألوان الصفوف

<code dir="ltr">rowColor</code> يعطي الصف أي لون CSS. يمزج الجدول قليلًا منه في خلفيته، فيبقى النص مقروءًا في المظهرين الفاتح والداكن.

## Master-Detail

![عميل مفتوح على طلباته](../images/detail-ar.png)

```tsx
import { createDetailSource } from '@nasaq/core';
import { DataGrid, type DetailOptions } from '@nasaq/grid';
import { useMemo } from 'react';

function CustomerOrders({ customer }: { customer: Customer }) {
  // الفلتر يحصر الصفوف، والقيم الافتراضية تملأ المفتاح الأجنبي في الجديد منها.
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
      label="الطلبات"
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
      title: 'الطلبات',
      render: (customer) => <CustomerOrders customer={customer} />,
    },
  ],
};

<DataGrid label="العملاء" source={customers} columns={customerColumns} detail={detail} />;
```

إذا تعددت `views` ظهرت كتبويبات، ويمكن لأي عرض أن يحوي مخططًا أو نموذجًا بدل الجدول. `isExpandable` يخفي الزر لصفوف لا تفاصيل لها، و`single` يبقي واحدًا مفتوحًا، و`maxHeight` يحدد أقصى ارتفاع (350 بكسل افتراضيًا).

## صفحات أم تمرير متواصل

بدون `pageSize` تتمرّر الصفوف باتصال ويُرسم المرئي منها فقط. ومصدر `createRemoteSource` يجلبها أيضًا عند ظهورها. أي مصدر آخر يحمّل كل الصفوف المطابقة، فأعطِ الكبير منها `pageSize`.

<code dir="ltr">height</code> يقبل أي ارتفاع CSS. <code dir="ltr">"100%"</code> يملأ اللوحة، و<code dir="ltr">"auto"</code> يكبر مع الصفوف.

## تذكّر ما اختاره المستخدم

- <code dir="ltr">storageKey</code> يحفظ الأعمدة والترتيب والتجميع والفلاتر في هذا المتصفح.
- <code dir="ltr">initialState</code> و`onStateChange` للحفظ في أي مكان آخر: في الرابط، أو في قاعدة بياناتك لكل شخص. الحالة بيانات خام.

## أوامر من الخارج

```tsx
import { DataGrid, type DataGridHandle } from '@nasaq/grid';
import { Button } from '@nasaq/ui';
import { useRef } from 'react';

function Orders() {
  const grid = useRef<DataGridHandle<Order>>(null);
  return (
    <>
      <Button onClick={() => grid.current?.exportTo('xlsx')}>Excel</Button>
      <Button onClick={() => grid.current?.showFilterEditor()}>الفلتر</Button>
      <DataGrid ref={grid} label="الطلبات" source={orders} columns={orderColumns} />
    </>
  );
}
```

## الحدود

- التصدير يشمل صفوف الجدول دون تفاصيلها.
- مع مصدر غير `remote` يُحسب التجميع وقوائم القيم في المتصفح من كل الصفوف المطابقة. أوقف التجميع بـ <code dir="ltr">groupable={false}</code> إن كانت كثيرة.
