# نسق

[English](README.md) · **العربية**

واجهات أعمال لـ React تعمل كما تعمل برامج سطح المكتب: شريط Ribbon، ولوحات قابلة للإرساء، ومستندات مبوّبة، وجدول بيانات يجمّع المستخدم فيه ويفلتر ويجمع ويعدّل دون أن يترك لوحة المفاتيح.

![القالب: شريط Ribbon ولوحات وجدول مجمّع](docs/images/shell-ar.png)

- **جدول البيانات**: تجميع بسحب العناوين، ومجاميع، وصف فلترة، وقوائم قيم، ومحرر فلتر، وتعديل في الخلايا، وMaster-Detail، وتصدير Excel وCSV.
- **أي عدد من الصفوف**: `@nasaq/server` يجيب الجدول من PostgreSQL. الفلترة والتجميع والمجاميع تتم هناك، ولا ينتقل إلا ما يظهر على الشاشة.
- **جدول محوري وتقارير للطباعة ومخططات**: من البيانات نفسها.
- **عربي وإنجليزي**: تخطيط من اليمين إلى اليسار، وبحث يعرف أن `احمد` هو `أحمد`.
- **بهويتك**: فاتح وداكن، ومظهران، وخمسة ألوان، ومتغيرات CSS لعلامتك.

## جرّبه

```bash
git clone https://github.com/l00ai/nasaq.git
cd nasaq
pnpm install
pnpm dev
```

يلزم Node 22.18 فأحدث وpnpm 11. افتح http://localhost:5173.

## استخدمه

```bash
pnpm run create ../my-app                      # مشروع جديد
pnpm run create ../shop/apps/web --add grid    # تطبيق قائم
```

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

الحزم غير منشورة على npm. الأمر أعلاه يضعها داخل مشروعك.

## التوثيق

| الدليل                                              | عن ماذا                                   |
| --------------------------------------------------- | ----------------------------------------- |
| [البداية](docs/ar/getting-started.md)               | التثبيت، ومشروع جديد أو قائم، والتحديث    |
| [البيانات](docs/ar/data.md)                         | الذاكرة وREST وأي خادم وPostgreSQL        |
| [الجدول](docs/ar/grid.md)                           | الأعمدة والتعديل وMaster-Detail والاختصارات |
| [الجدول المحوري](docs/ar/pivot.md)                  | الملخصات المتقاطعة                        |
| [التقارير والمخططات](docs/ar/reports-and-charts.md) | تقارير A4 ومخططات وبطاقات مؤشرات          |
| [النماذج والإطار](docs/ar/forms-and-layout.md)       | النماذج والنوافذ وإطار سطح المكتب         |
| [المظهر واللغات](docs/ar/theming.md)                | المظاهر والألوان والعربية والإنجليزية       |
| [البنية](docs/ar/architecture.md)                   | كيف بُنيت ولماذا                           |

## الحزم

| الحزمة           | المحتوى                                                                  |
| ---------------- | ------------------------------------------------------------------------ |
| `@nasaq/core`    | مصادر البيانات، والفلترة والترتيب والتجميع، والتنسيق، والتصدير. بلا React |
| `@nasaq/ui`      | المظاهر والمدخلات والنماذج والنوافذ والقوائم                              |
| `@nasaq/grid`    | جدول البيانات                                                            |
| `@nasaq/pivot`   | الجدول المحوري                                                           |
| `@nasaq/charts`  | أعمدة وخطوط ومساحات ودوائر وبطاقات مؤشرات                                |
| `@nasaq/reports` | تقارير مجمّعة على صفحات A4                                                |
| `@nasaq/layout`  | إطار التطبيق، والـ Ribbon، واللوحات، والمستندات المبوّبة                  |
| `@nasaq/server`  | إجابة الجدول من PostgreSQL                                               |

## الحالة

الإصدار 0.1: قد تتغيّر الأسماء والخيارات.

## الرخصة

[Apache 2.0](LICENSE)
