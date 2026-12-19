import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  DateField,
  Dialog,
  email as emailRule,
  Field,
  Form,
  IconButton,
  Menu,
  MultiSelect,
  min,
  NumberField,
  RadioGroup,
  required,
  Select,
  Switch,
  Tabs,
  TextArea,
  TextField,
  useConfirm,
  useForm,
  useToast,
} from '@nasaq/ui';
import { useState } from 'react';

const cities = ['عمّان', 'إربد', 'الزرقاء', 'العقبة', 'السلط', 'مادبا', 'الكرك'].map((label) => ({
  value: label,
  label,
}));

function SampleForm() {
  const toast = useToast();
  const form = useForm({
    initialValues: {
      name: '',
      email: '',
      city: null as string | null,
      tags: [] as string[],
      birthday: null as string | null,
      limit: 1500 as number | null,
      kind: 'person' as string | null,
      active: true,
      notes: '',
    },
    rules: { name: [required()], email: [required(), emailRule()], limit: [min(100)] },
    onSubmit: () => toast('تم حفظ البيانات', { tone: 'success' }),
  });
  return (
    <Form form={form} columns={2} aria-label="نموذج عميل">
      <Field form={form} name="name" label="الاسم">
        {(field) => <TextField {...field} />}
      </Field>
      <Field form={form} name="email" label="البريد الإلكتروني">
        {(field) => <TextField {...field} type="email" />}
      </Field>
      <Field form={form} name="city" label="المدينة">
        {(field) => <Select {...field} options={cities} clearable />}
      </Field>
      <Field form={form} name="tags" label="مناطق التوصيل">
        {(field) => <MultiSelect {...field} options={cities} />}
      </Field>
      <Field form={form} name="birthday" label="تاريخ البداية" hint="مثال: 31/1/2026">
        {(field) => <DateField {...field} />}
      </Field>
      <Field form={form} name="limit" label="الحد الائتماني">
        {(field) => <NumberField {...field} step={100} suffix="USD" />}
      </Field>
      <Field form={form} name="kind" label="النوع">
        {(field) => (
          <RadioGroup
            {...field}
            options={[
              { value: 'person', label: 'فرد' },
              { value: 'company', label: 'شركة' },
            ]}
          />
        )}
      </Field>
      <Field form={form} name="active" label="الحالة">
        {(field) => <Switch {...field}>فعّال</Switch>}
      </Field>
      <Field form={form} name="notes" label="ملاحظات" span={2}>
        {(field) => <TextArea {...field} rows={3} />}
      </Field>
      <div className="row">
        <Button type="submit" variant="primary" loading={form.isSubmitting}>
          حفظ
        </Button>
        <Button disabled={!form.isDirty} onClick={() => form.reset()}>
          تراجع
        </Button>
      </div>
    </Form>
  );
}

export function ComponentsPage() {
  const confirm = useConfirm();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [checked, setChecked] = useState(true);

  return (
    <div className="page">
      <Card title="نموذج" description="التحقق يعمل عند مغادرة الحقل وعند الحفظ">
        <SampleForm />
      </Card>

      <Card title="أزرار ونوافذ">
        <div className="page-stack">
          <div className="row">
            <Button variant="primary" icon="plus" onClick={() => setOpen(true)}>
              فتح نافذة
            </Button>
            <Button onClick={() => toast('تم إرسال الطلب', { tone: 'success' })}>إشعار</Button>
            <Button variant="ghost">ثانوي</Button>
            <Button
              variant="danger"
              icon="trash"
              onClick={async () => {
                const ok = await confirm({
                  title: 'حذف العميل؟',
                  message: 'لا يمكن التراجع عن الحذف.',
                  confirmLabel: 'حذف',
                  danger: true,
                });
                if (ok) toast('تم الحذف');
              }}
            >
              حذف
            </Button>
            <Button loading>جارٍ الحفظ</Button>
            <Menu
              items={[
                { label: 'تعديل', icon: 'pencil', onSelect: () => toast('تعديل') },
                { label: 'تنزيل', icon: 'download', onSelect: () => toast('تنزيل') },
                'separator',
                { label: 'حذف', icon: 'trash', danger: true, onSelect: () => toast('حذف') },
              ]}
              trigger={(props) => <IconButton {...props} label="المزيد" icon="more" />}
            />
            <Checkbox value={checked} onValueChange={setChecked}>
              أوافق
            </Checkbox>
          </div>
          <div className="row">
            <Badge>مسودة</Badge>
            <Badge tone="accent">جديد</Badge>
            <Badge tone="success">مدفوع</Badge>
            <Badge tone="warning">معلّق</Badge>
            <Badge tone="danger">ملغى</Badge>
          </div>
          <Alert tone="warning">تنتهي صلاحية الاشتراك بعد 3 أيام.</Alert>
          <Tabs
            label="أقسام"
            items={[
              { id: 'a', label: 'عام', content: 'معلومات عامة' },
              { id: 'b', label: 'الفواتير', content: 'قائمة الفواتير' },
              { id: 'c', label: 'السجل', content: 'آخر التغييرات' },
            ]}
          />
        </div>
      </Card>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="عميل جديد"
        footer={<Button onClick={() => setOpen(false)}>إغلاق</Button>}
      >
        <Select
          aria-label="المدينة"
          value={null}
          onValueChange={() => {}}
          options={cities}
          placeholder="اختر مدينة"
        />
      </Dialog>
    </div>
  );
}
