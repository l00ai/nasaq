# النماذج والإطار

[البداية](getting-started.md) · [البيانات](data.md) · [الجدول](grid.md) · [المحوري](pivot.md) · [التقارير والمخططات](reports-and-charts.md) · [النماذج والإطار](forms-and-layout.md) · [المظهر واللغات](theming.md) · [البنية](architecture.md)

## النماذج

```tsx
import { Button, Field, Form, NumberField, TextField, min, required, useForm } from '@nasaq/ui';

function ProductForm() {
  const form = useForm({
    initialValues: { name: '', price: null as number | null },
    rules: { name: [required()], price: [required(), min(0)] },
    async onSubmit(values, { setErrors }) {
      // رمي خطأ يعرض رسالته فوق النموذج ويُبقي ما كُتب.
      const result = await api.createProduct(values);
      if (result.nameTaken) setErrors({ name: 'هذا الاسم مستخدم.' });
    },
  });
  return (
    <Form form={form} columns={2}>
      <Field form={form} name="name" label="الاسم">
        {(field) => <TextField {...field} />}
      </Field>
      <Field form={form} name="price" label="السعر">
        {(field) => <NumberField {...field} />}
      </Field>
      <Button type="submit" variant="primary">
        حفظ
      </Button>
    </Form>
  );
}
```

- القواعد: `required` و`email` و`min` و`max` و`minLength` و`maxLength` و`pattern`. وقاعدتك الخاصة دالة ترجع خطأ أو null.
- <code dir="ltr">schema</code> يقبل Zod أو Valibot أو ArkType.
- المدخلات: `TextField` و`TextArea` و`NumberField` و`DateField` و`Select` و`MultiSelect` و`Checkbox` و`Switch` و`RadioGroup` و`Calendar`. لها الشكل نفسه، فيعمل أي منها في النموذج وفي خلية الجدول.
- <code dir="ltr">Select</code> يقبل أيضًا <code dir="ltr">{ search, find }</code> لقائمة على الخادم.

## النوافذ والرسائل

```tsx
import { Button, useConfirm, useToast } from '@nasaq/ui';

function ArchiveButton() {
  const confirm = useConfirm();
  const toast = useToast();
  return (
    <Button
      onClick={async () => {
        if (!(await confirm({ title: 'أرشفة هذا الطلب؟', danger: true }))) return;
        await api.archive();
        toast('تمت الأرشفة', { tone: 'success' });
      }}
    >
      أرشفة
    </Button>
  );
}
```

ومعها `Dialog` و`Popover` و`Menu` و`useContextMenu`. تستخدم الطبقة العليا للمتصفح، فلا تقصّها أي حاوية.

## إطار بشكل برامج سطح المكتب

![القالب](../images/shell-ar.png)

```tsx
import '@nasaq/layout/styles.css';

import { AppFrame, DockLayout, type DocumentItem, DocumentTabs, Ribbon } from '@nasaq/layout';
import { useState } from 'react';

function Shell({ documents }: { documents: DocumentItem[] }) {
  const [active, setActive] = useState<string | null>('orders');
  return (
    <AppFrame
      title="تطبيقي"
      ribbon={
        <Ribbon
          pages={[
            {
              id: 'home',
              title: 'الرئيسية',
              groups: [
                {
                  id: 'records',
                  title: 'السجلات',
                  items: [{ id: 'new', label: 'جديد', icon: 'addRow', onClick: addOrder }],
                },
              ],
            },
          ]}
        />
      }
    >
      <DockLayout
        storageKey="app.dock"
        panels={[{ id: 'navigation', title: 'التنقل', side: 'start', content: <Menu /> }]}
      >
        <DocumentTabs
          documents={documents}
          active={active}
          onActiveChange={setActive}
          onClose={closeDocuments}
        />
      </DockLayout>
    </AppFrame>
  );
}
```

- الـ Ribbon بيانات: صفحات ومجموعات وأزرار. والزر يمكن أن يكون تبديلًا، أو يفتح قائمة، أو يحمل أي محتوى.
- اللوحات ترسو في `start` أو `end` أو `bottom`، أو تطفو، أو تختفي عند الحافة. وتحت عرض 760 بكسل تختفي كلها وتترك المساحة للمستند.
- المستند يحتفظ بحالته حين يكون غيره في المقدمة.

القالب يجمع كل ذلك: [app.tsx](../../templates/starter/src/app.tsx) و[ribbon.tsx](../../templates/starter/src/ribbon.tsx).
