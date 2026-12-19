# المظهر واللغات

[البداية](getting-started.md) · [البيانات](data.md) · [الجدول](grid.md) · [المحوري](pivot.md) · [التقارير والمخططات](reports-and-charts.md) · [النماذج والإطار](forms-and-layout.md) · [المظهر واللغات](theming.md) · [البنية](architecture.md)

```tsx
import { NasaqProvider } from '@nasaq/ui';

<NasaqProvider
  storageKey="app.settings"
  defaults={{ locale: 'ar', currency: 'JOD', theme: 'system', skin: 'fluent', accent: 'blue' }}
  messages={{ 'grid.newItemRow': 'أضف منتجًا' }}
>
  <App />
</NasaqProvider>;
```

<div dir="rtl">

| الإعداد            | القيم                                        |
| ----------------- | -------------------------------------------- |
| `theme`           | `light` و`dark` و`system`                    |
| `skin`            | `fluent` بحواف دائرية، و`office` مسطّح        |
| `accent`          | `blue` و`green` و`purple` و`red` و`graphite` |
| `density`         | `compact` لسطح المكتب، و`comfortable` للمس   |
| `locale`          | أي رمز BCP 47: `ar` و`ar-JO` و`en-US`        |
| `currency`        | رمز ISO 4217                                 |
| `numberingSystem` | `latn` لـ 123، و`arab` لـ ١٢٣                |

</div>

<code dir="ltr">defaults</code> تسري حتى يغيّر المستخدم شيئًا. و`settings` يقررها تطبيقك وتغلب.

## هويتك

```css
:root {
  --nq-brand: #0b6e63;
  --nq-radius: 2px;
}
```

أنماط المكتبة داخل طبقة CSS، فأي قاعدة عادية عندك تتغلب عليها دون <code dir="ltr">!important</code>.

## اللغات

العربية والإنجليزية جاهزتان. الاتجاه يتبع اللغة، والتخطيط ينعكس معه. و`messages` يعيد صياغة أي نص، أو يضيف لغة أخرى.

البحث يتجاهل الهمزات والتشكيل والتاء المربوطة وشكل الأرقام: كتابة `احمد` تجد `أحمد`.

```tsx
import { Button, useFormat, useNasaq } from '@nasaq/ui';

function LanguageButton() {
  const { settings, updateSettings } = useNasaq();
  const format = useFormat();
  return (
    <Button onClick={() => updateSettings({ locale: settings.locale === 'ar' ? 'en' : 'ar' })}>
      {format.currency(1250)}
    </Button>
  );
}
```
