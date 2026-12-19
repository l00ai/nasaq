# Theming and languages

[Getting started](getting-started.md) · [Data](data.md) · [Grid](grid.md) · [Pivot](pivot.md) · [Reports and charts](reports-and-charts.md) · [Forms and layout](forms-and-layout.md) · [Theming and languages](theming.md) · [Architecture](architecture.md)

```tsx
import { NasaqProvider } from '@nasaq/ui';

<NasaqProvider
  storageKey="app.settings"
  defaults={{ locale: 'ar', currency: 'JOD', theme: 'system', skin: 'fluent', accent: 'blue' }}
  messages={{ 'grid.newItemRow': 'Add a product' }}
>
  <App />
</NasaqProvider>;
```

| Setting           | Values                                          |
| ----------------- | ----------------------------------------------- |
| `theme`           | `light`, `dark`, `system`                       |
| `skin`            | `fluent` (rounded), `office` (flat)             |
| `accent`          | `blue`, `green`, `purple`, `red`, `graphite`    |
| `density`         | `compact` for desktops, `comfortable` for touch |
| `locale`          | Any BCP 47 tag: `ar`, `ar-JO`, `en-US`          |
| `currency`        | An ISO 4217 code                                |
| `numberingSystem` | `latn` for 123, `arab` for ١٢٣                  |

`defaults` apply until the person changes something. `settings` are decided by your application and win.

## Your brand

```css
:root {
  --nq-brand: #0b6e63;
  --nq-radius: 2px;
}
```

The library's styles live in a cascade layer, so any ordinary rule of yours wins without `!important`.

## Languages

English and Arabic are built in. The direction follows the language, and layouts mirror for right-to-left. `messages` rewords any string, or supplies another language.

Search ignores hamza forms, diacritics, taa marbuta and digit shapes: typing `احمد` finds `أحمد`.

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
