import { Button, Dialog, Field, Form, useForm } from '@nasaq/ui';
import { useId } from 'react';
import { createDraft, type Draft, editableColumns } from '../model/edit';
import { useGridContext } from './context';
import { ColumnEditor } from './editors';

export interface EditDialogProps<T> {
  row: T | null;
  initial: Partial<T>;
  formColumns: 1 | 2 | 3;
}

export function EditDialog<T>({ row, initial, formColumns }: EditDialogProps<T>) {
  const { api, t, columns } = useGridContext<T>();
  const formId = useId();
  const editable = editableColumns(columns, row);
  const form = useForm<Draft>({
    initialValues: createDraft(editable, row ?? initial),
    rules: Object.fromEntries(editable.map(({ field, rules = [] }) => [field, rules])),
    onSubmit: (draft) => api.save(row, draft, true),
  });
  return (
    <Dialog
      open
      persistent
      size={formColumns === 1 ? 'md' : 'lg'}
      title={row ? t('grid.editRow') : t('grid.newRow')}
      onClose={() => api.stopEdit(true)}
      footer={
        <>
          <Button type="submit" form={formId} variant="primary" loading={form.isSubmitting}>
            {t('grid.save')}
          </Button>
          <Button onClick={() => api.stopEdit(true)}>{t('grid.cancel')}</Button>
        </>
      }
    >
      <Form form={form} id={formId} columns={formColumns}>
        {editable.map((column) => (
          <Field key={column.id} form={form} name={column.field} label={column.title}>
            {(control) => <ColumnEditor column={column} control={control} />}
          </Field>
        ))}
      </Form>
    </Dialog>
  );
}
