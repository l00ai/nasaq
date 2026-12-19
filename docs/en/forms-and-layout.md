# Forms and layout

[Getting started](getting-started.md) · [Data](data.md) · [Grid](grid.md) · [Pivot](pivot.md) · [Reports and charts](reports-and-charts.md) · [Forms and layout](forms-and-layout.md) · [Theming and languages](theming.md) · [Architecture](architecture.md)

## Forms

```tsx
import { Button, Field, Form, NumberField, TextField, min, required, useForm } from '@nasaq/ui';

function ProductForm() {
  const form = useForm({
    initialValues: { name: '', price: null as number | null },
    rules: { name: [required()], price: [required(), min(0)] },
    async onSubmit(values, { setErrors }) {
      // Throwing shows the message above the form and keeps what was typed.
      const result = await api.createProduct(values);
      if (result.nameTaken) setErrors({ name: 'This name is in use.' });
    },
  });
  return (
    <Form form={form} columns={2}>
      <Field form={form} name="name" label="Name">
        {(field) => <TextField {...field} />}
      </Field>
      <Field form={form} name="price" label="Price">
        {(field) => <NumberField {...field} />}
      </Field>
      <Button type="submit" variant="primary">
        Save
      </Button>
    </Form>
  );
}
```

- Rules: `required`, `email`, `min`, `max`, `minLength`, `maxLength`, `pattern`. A rule of your own is a function that returns an error or null.
- `schema` accepts Zod, Valibot or ArkType.
- Inputs: `TextField`, `TextArea`, `NumberField`, `DateField`, `Select`, `MultiSelect`, `Checkbox`, `Switch`, `RadioGroup`, `Calendar`. They share one shape, so each works in a form and in a grid cell.
- `Select` also takes `{ search, find }` for a list that lives on a server.

## Dialogs and messages

```tsx
import { Button, useConfirm, useToast } from '@nasaq/ui';

function ArchiveButton() {
  const confirm = useConfirm();
  const toast = useToast();
  return (
    <Button
      onClick={async () => {
        if (!(await confirm({ title: 'Archive this order?', danger: true }))) return;
        await api.archive();
        toast('Archived', { tone: 'success' });
      }}
    >
      Archive
    </Button>
  );
}
```

`Dialog`, `Popover`, `Menu` and `useContextMenu` are there too. They use the browser's own top layer, so no container clips them.

## A desktop shell

![The template](../images/shell-en.png)

```tsx
import '@nasaq/layout/styles.css';

import { AppFrame, DockLayout, type DocumentItem, DocumentTabs, Ribbon } from '@nasaq/layout';
import { useState } from 'react';

function Shell({ documents }: { documents: DocumentItem[] }) {
  const [active, setActive] = useState<string | null>('orders');
  return (
    <AppFrame
      title="My application"
      ribbon={
        <Ribbon
          pages={[
            {
              id: 'home',
              title: 'Home',
              groups: [
                {
                  id: 'records',
                  title: 'Records',
                  items: [{ id: 'new', label: 'New', icon: 'addRow', onClick: addOrder }],
                },
              ],
            },
          ]}
        />
      }
    >
      <DockLayout
        storageKey="app.dock"
        panels={[{ id: 'navigation', title: 'Navigation', side: 'start', content: <Menu /> }]}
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

- The ribbon is data: pages, groups and buttons. A button can toggle, open a menu, or hold any content.
- Panels dock at `start`, `end` or `bottom`, float, or hide at the edge. Below 760 pixels they all hide, leaving the room to the document.
- Documents keep their state while another one is in front.

The template puts it all together: [app.tsx](../../templates/starter/src/app.tsx) and [ribbon.tsx](../../templates/starter/src/ribbon.tsx).
