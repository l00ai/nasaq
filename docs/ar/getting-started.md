# البداية

[البداية](getting-started.md) · [البيانات](data.md) · [الجدول](grid.md) · [المحوري](pivot.md) · [التقارير والمخططات](reports-and-charts.md) · [النماذج والإطار](forms-and-layout.md) · [المظهر واللغات](theming.md) · [البنية](architecture.md)

## ما تحتاجه

- إصدار Node 22.18 فأحدث، وpnpm 11
- إصدار React 19.2 فأحدث في التطبيق الذي يستخدم المكتبة

## تشغيل القالب

```bash
git clone https://github.com/l00ai/nasaq.git
cd nasaq
pnpm install
pnpm dev
```

افتح http://localhost:5173. القالب مربوط بالكود المصدري للمكتبة، فأي تعديل في <code dir="ltr">packages/</code> يظهر مباشرة.

<code dir="ltr">pnpm dev:network</code> يفتحه لبقية الأجهزة على شبكتك. عندها يستطيع أي جهاز عليها قراءة ملفات المشروع، فلا تستخدمه على شبكة عامة.

## مشروع جديد

```bash
pnpm run create ../my-app
```

ينسخ القالب إلى مجلد مستقل ويضع حزم المكتبة داخل <code dir="ltr">vendor/</code>. المشروع الناتج لا يحتاج هذا المستودع ولا سجلّ npm. الحزم غير منشورة على npm.

لتحديث المكتبة في مشروع لاحقًا دون المساس بكوده:

```bash
pnpm run create ../my-app --update
```

## الإضافة إلى تطبيق قائم

```bash
pnpm run create ../shop/apps/web --add grid
```

يقبل <code dir="ltr">--add</code> أيًّا من `core` و`ui` و`grid` و`charts` و`pivot` و`reports` و`layout` و`server`، مفصولة بفواصل، ويجلب ما تعتمد عليه. يعدّل `package.json` و`pnpm-workspace.yaml`، فالتطبيق يجب أن يستخدم pnpm. ثم:

```tsx
import '@nasaq/ui/styles.css'; // بلا base.css، لأنه يضبط الصفحة كلها
import '@nasaq/grid/styles.css';

import { DataGrid } from '@nasaq/grid';
import { NasaqProvider } from '@nasaq/ui';

<NasaqProvider embedded settings={{ locale: 'ar', theme: 'light' }}>
  <DataGrid label="الطلبات" source={orders} columns={orderColumns} />
</NasaqProvider>;
```

- استورد ملفات التنسيق من TypeScript كما في المثال، لا بـ <code dir="ltr">@import</code> داخل CSS، وإلا قد يبقى التنسيق القديم بعد التحديث.
- <code dir="ltr">embedded</code> يحصر اللغة والمظهر والخط داخل المزوّد ولا يلمس <code dir="ltr">&lt;html&gt;</code>.
- لأخذ ألوان تطبيقك اضبط المتغيرات على <code dir="ltr">.nq-root</code>، مثل <code dir="ltr">--nq-accent: var(--brand)</code>.
- مع Tailwind 4 ضع هذا السطر أول ملف CSS، قبل <code dir="ltr">@import "tailwindcss"</code>: <code dir="ltr">@layer theme, base, nq, components, utilities;</code>
- في Next.js حمّل الجدول بـ <code dir="ltr">dynamic(…, { ssr: false })</code> إذا استخدمت `storageKey`.

## أول جدول

```tsx
import '@nasaq/ui/base.css';
import '@nasaq/ui/styles.css';
import '@nasaq/grid/styles.css';

import { createArraySource } from '@nasaq/core';
import { DataGrid } from '@nasaq/grid';
import { NasaqProvider } from '@nasaq/ui';
import { createRoot } from 'react-dom/client';

const people = createArraySource(
  [
    { id: 1, name: 'سارة', city: 'عمّان', total: 30 },
    { id: 2, name: 'عمر', city: 'إربد', total: 10 },
  ],
  { key: 'id' },
);

createRoot(document.getElementById('root') as HTMLElement).render(
  <NasaqProvider defaults={{ locale: 'ar', currency: 'JOD', theme: 'system' }}>
    <DataGrid
      label="الأشخاص"
      source={people}
      columns={[
        { field: 'name', title: 'الاسم' },
        { field: 'city', title: 'المدينة' },
        { field: 'total', title: 'الإجمالي', type: 'number', format: 'currency', summary: 'sum' },
      ]}
    />
  </NasaqProvider>,
);
```

التالي: [من أين تأتي الصفوف](data.md)، و[ما يستطيعه الجدول](grid.md).

## الأوامر

<div dir="rtl">

| الأمر                                                  | الوظيفة                                         |
| ----------------------------------------------------- | ----------------------------------------------- |
| `pnpm dev`                                            | القالب مع الكود المصدري للمكتبة                 |
| `pnpm test`                                           | كل الاختبارات                                    |
| `pnpm check`                                          | الفحص والأنواع وأمثلة التوثيق والاختبارات والبناء |
| `pnpm format`                                         | تنسيق الكود                                     |
| <code dir="ltr">pnpm run create &lt;folder&gt;</code> | مشروع جديد                                      |

</div>
